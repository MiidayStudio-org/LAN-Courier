package websocket

import (
	"encoding/json"
	"log"
	"net"
	"net/http"
	"strings"
	"sync"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
	"github.com/miidaystudio/lan-courier/server/internal/subnet"
)

const DefaultRoom = "STUDIO-LAN"

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

type PeerDTO struct {
	ID         string `json:"id"`
	DeviceName string `json:"deviceName"`
	DeviceType string `json:"deviceType"`
	IPAddress  string `json:"ipAddress"`
	IP         string `json:"ip"`
}

// Hub is a thread-safe in-memory signaling broker (zero Redis, zero database).
type Hub struct {
	rooms   map[string]map[string]*Client // roomCode -> peerID -> *Client
	clients map[string]*Client            // peerID -> *Client
	mu      sync.RWMutex

	Register   chan *Client
	Unregister chan *Client
	Route      chan *Envelope
}

func NewHub() *Hub {
	return &Hub{
		rooms:      make(map[string]map[string]*Client),
		clients:    make(map[string]*Client),
		Register:   make(chan *Client),
		Unregister: make(chan *Client),
		Route:      make(chan *Envelope),
	}
}

func normalizeRoom(room string) string {
	trimmed := strings.TrimSpace(room)
	trimmed = strings.TrimPrefix(trimmed, "#")
	if trimmed == "" {
		return DefaultRoom
	}
	return strings.ToUpper(trimmed)
}

// extractClientIP retrieves client IP from X-Real-IP, X-Forwarded-For, or RemoteAddr (port stripped).
func extractClientIP(r *http.Request) string {
	var rawIP string
	if ip := r.Header.Get("X-Real-IP"); ip != "" {
		rawIP = strings.TrimSpace(ip)
	} else if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		if len(parts) > 0 {
			rawIP = strings.TrimSpace(parts[0])
		}
	} else {
		host, _, err := net.SplitHostPort(r.RemoteAddr)
		if err == nil {
			rawIP = host
		} else {
			rawIP = r.RemoteAddr
		}
	}

	rawIP = strings.TrimPrefix(rawIP, "::ffff:")
	if rawIP == "127.0.0.1" || rawIP == "::1" || rawIP == "localhost" || rawIP == "" {
		if lanIP := subnet.GetPrimaryHostLANIP(); lanIP != "" {
			return lanIP
		}
	}
	return rawIP
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.Register:
			h.mu.Lock()
			if _, ok := h.rooms[client.RoomCode]; !ok {
				h.rooms[client.RoomCode] = make(map[string]*Client)
			}
			h.rooms[client.RoomCode][client.ID] = client
			h.clients[client.ID] = client
			currentRoom := client.RoomCode
			h.mu.Unlock()

			log.Printf("[Hub] Client Joined: %s (%s) | IP: %s | Room: %s", client.DeviceName, client.ID, client.IP, currentRoom)
			h.broadcastPeerList(currentRoom)

		case client := <-h.Unregister:
			h.mu.Lock()
			roomCode := client.RoomCode
			if room, ok := h.rooms[roomCode]; ok {
				if _, exists := room[client.ID]; exists {
					delete(room, client.ID)
					close(client.Send)
					if len(room) == 0 {
						delete(h.rooms, roomCode)
					}
				}
			}
			delete(h.clients, client.ID)
			h.mu.Unlock()

			log.Printf("[Hub] Client Left: %s (%s) | Room: %s", client.DeviceName, client.ID, roomCode)
			h.broadcastPeerList(roomCode)

		case env := <-h.Route:
			if env.To != "" {
				// Direct signaling between peers in the same room by socket ID
				h.mu.RLock()
				targetClient, targetExists := h.clients[env.To]
				senderClient, senderExists := h.clients[env.From]
				sameRoom := targetExists && (!senderExists || targetClient.RoomCode == senderClient.RoomCode)
				h.mu.RUnlock()

				if sameRoom {
					if b, err := json.Marshal(env); err == nil {
						select {
						case targetClient.Send <- b:
						default:
							log.Printf("[Hub] Send buffer full for target peer: %s", env.To)
						}
					}
				}
			} else {
				// Room broadcast (excluding sender)
				targetRoom := normalizeRoom(env.RoomCode)
				if env.RoomCode == "" {
					h.mu.RLock()
					if sender, ok := h.clients[env.From]; ok {
						targetRoom = sender.RoomCode
					}
					h.mu.RUnlock()
				}
				h.broadcastEnvelopeToRoom(targetRoom, env.From, *env)
			}
		}
	}
}

// SwitchRoom moves a client seamlessly between STUDIO-LAN and ephemeral CODE-XXXXXX rooms.
func (h *Hub) SwitchRoom(client *Client, newRoomCode string) {
	targetRoom := normalizeRoom(newRoomCode)

	h.mu.Lock()
	oldRoomCode := client.RoomCode
	if oldRoomCode == targetRoom {
		h.mu.Unlock()
		h.broadcastPeerList(targetRoom)
		return
	}

	if oldRoom, ok := h.rooms[oldRoomCode]; ok {
		delete(oldRoom, client.ID)
		if len(oldRoom) == 0 {
			delete(h.rooms, oldRoomCode)
		}
	}

	client.RoomCode = targetRoom
	if _, ok := h.rooms[targetRoom]; !ok {
		h.rooms[targetRoom] = make(map[string]*Client)
	}
	h.rooms[targetRoom][client.ID] = client
	h.mu.Unlock()

	log.Printf("[Hub] Peer %s switched room [%s] -> [%s]", client.DeviceName, oldRoomCode, targetRoom)
	h.broadcastPeerList(oldRoomCode)
	h.broadcastPeerList(targetRoom)
}

func (h *Hub) broadcastPeerList(roomCode string) {
	h.mu.RLock()
	room, ok := h.rooms[roomCode]
	if !ok {
		h.mu.RUnlock()
		return
	}

	peerList := make([]PeerDTO, 0, len(room))
	recipients := make([]*Client, 0, len(room))
	for _, c := range room {
		peerList = append(peerList, PeerDTO{
			ID:         c.ID,
			DeviceName: c.DeviceName,
			DeviceType: c.DeviceType,
			IPAddress:  c.IP,
			IP:         c.IP,
		})
		recipients = append(recipients, c)
	}
	h.mu.RUnlock()

	payloadBytes, err := json.Marshal(map[string]interface{}{
		"roomCode": roomCode,
		"peers":    peerList,
	})
	if err != nil {
		return
	}

	envelope := Envelope{
		Type:     "peer-list",
		From:     "server",
		RoomCode: roomCode,
		Payload:  json.RawMessage(payloadBytes),
	}

	envelopeBytes, err := json.Marshal(envelope)
	if err != nil {
		return
	}

	for _, client := range recipients {
		select {
		case client.Send <- envelopeBytes:
		default:
		}
	}
}

func (h *Hub) broadcastEnvelopeToRoom(roomCode, senderID string, env Envelope) {
	h.mu.RLock()
	room, ok := h.rooms[roomCode]
	if !ok {
		h.mu.RUnlock()
		return
	}

	recipients := make([]*Client, 0, len(room))
	for id, c := range room {
		if id != senderID {
			recipients = append(recipients, c)
		}
	}
	h.mu.RUnlock()

	b, err := json.Marshal(env)
	if err != nil {
		return
	}

	for _, client := range recipients {
		select {
		case client.Send <- b:
		default:
		}
	}
}

// ServeWS upgrades the HTTP connection and registers the peer in STUDIO-LAN or ?room=CODE-XXXXXX.
func (h *Hub) ServeWS(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("[Hub] Upgrade error: %v", err)
		return
	}

	clientIP := extractClientIP(r)
	query := r.URL.Query()

	deviceName := query.Get("name")
	if deviceName == "" {
		deviceName = query.Get("deviceName")
	}
	if deviceName == "" {
		deviceName = "Studio Device"
	}

	deviceType := query.Get("deviceType")
	if deviceType == "" {
		deviceType = "desktop"
	}

	peerID := query.Get("id")
	if peerID == "" {
		peerID = query.Get("peerId")
	}
	if peerID == "" {
		peerID = uuid.New().String()
	}

	roomParam := query.Get("room")
	if roomParam == "" {
		roomParam = query.Get("roomCode")
	}
	roomCode := normalizeRoom(roomParam)

	client := &Client{
		Hub:        h,
		Conn:       conn,
		Send:       make(chan []byte, 256),
		ID:         peerID,
		DeviceName: deviceName,
		DeviceType: deviceType,
		RoomCode:   roomCode,
		IP:         clientIP,
	}

	h.Register <- client

	go client.WritePump()
	go client.ReadPump()
}
