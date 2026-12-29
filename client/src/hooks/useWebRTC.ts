import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Peer,
  SignalingMessage,
  FileMetadata,
  TransferState,
  ConsentRequest,
  SecretNote,
  ReceivedFile,
  LedgerEntry,
} from '../types';
import { getDeviceIdentity } from '../utils/names';
import { encryptText, decryptText, EncryptedPayload } from '../utils/crypto';
import {
  playConnectSound,
  playTransferStartSound,
  playTransferCompleteSound,
  playSecretSound,
} from '../lib/audio';
import { FileItem } from '../utils/fileTree';

const CHUNK_SIZE = 64 * 1024; // 64 KB binary chunks
const MAX_BUFFERED_AMOUNT = 8 * 1024 * 1024; // 8 MB backpressure threshold
const LOW_BUFFERED_THRESHOLD = 2 * 1024 * 1024; // 2 MB resume threshold
const DEFAULT_STUDIO_ROOM = 'STUDIO-LAN';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 10,
};

function normalizeRoomCode(code: string | null | undefined): string {
  const cleaned = (code || '').trim().replace(/^#/, '').toUpperCase();
  return cleaned || DEFAULT_STUDIO_ROOM;
}

function resolveMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (/\.(mp4|mov|m4v|mkv|webm)$/.test(lower)) return 'video/mp4';
  return 'application/octet-stream';
}

export function useWebRTC() {
  const [self, setSelf] = useState(getDeviceIdentity());
  const [peers, setPeers] = useState<Peer[]>([]);
  const [myIP, setMyIP] = useState<string>('');
  const [roomCode, setRoomCode] = useState<string>(() =>
    normalizeRoomCode(localStorage.getItem('lan_courier_room_code'))
  );
  const [isCustomRoom, setIsCustomRoom] = useState<boolean>(() => {
    const saved = normalizeRoomCode(localStorage.getItem('lan_courier_room_code'));
    return saved !== DEFAULT_STUDIO_ROOM;
  });
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [activeTransfers, setActiveTransfers] = useState<Map<string, TransferState>>(new Map());
  const [pendingConsent, setPendingConsent] = useState<ConsentRequest | null>(null);
  const [secretNotes, setSecretNotes] = useState<SecretNote[]>([]);
  const [receivedFiles, setReceivedFiles] = useState<ReceivedFile[]>([]);
  const [transferLedger, setTransferLedger] = useState<LedgerEntry[]>(() => {
    try {
      const saved = localStorage.getItem('lan_courier_ledger');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const wsRef = useRef<WebSocket | null>(null);
  const peersRef = useRef<Peer[]>([]);
  const roomCodeRef = useRef<string>(roomCode);
  const peerConnections = useRef<Map<string, RTCPeerConnection>>(new Map());
  const dataChannels = useRef<Map<string, RTCDataChannel>>(new Map());

  useEffect(() => {
    peersRef.current = peers;
  }, [peers]);

  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);

  useEffect(() => {
    try {
      localStorage.setItem('lan_courier_ledger', JSON.stringify(transferLedger.slice(0, 50)));
    } catch {
      // Ignore storage quota errors
    }
  }, [transferLedger]);

  // Receiver-side assembling buffers
  const receivingBuffers = useRef<
    Map<
      string,
      {
        metadata: FileMetadata;
        senderId: string;
        senderName: string;
        chunks: ArrayBuffer[];
        receivedBytes: number;
        startTime: number;
        lastCalcTime: number;
        lastCalcBytes: number;
      }
    >
  >(new Map());

  // Sender file queue for consent-gated transfers
  const pendingFilesToSend = useRef<
    Map<string, { items: FileItem[]; targetPeerId: string; targetPeerName: string }>
  >(new Map());

  const updateTransfer = useCallback((id: string, updater: (prev: TransferState) => TransferState) => {
    setActiveTransfers((prev) => {
      const next = new Map(prev);
      const current = next.get(id);
      if (current) {
        next.set(id, updater(current));
      }
      return next;
    });
  }, []);

  const recordToLedger = useCallback((entry: LedgerEntry) => {
    setTransferLedger((prev) => [entry, ...prev.filter((e) => e.id !== entry.id)].slice(0, 50));
  }, []);

  const sendEnvelope = useCallback((env: Partial<SignalingMessage>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(env));
    }
  }, []);

  const closeAllPeerConnections = useCallback(() => {
    peerConnections.current.forEach((pc) => pc.close());
    peerConnections.current.clear();
    dataChannels.current.clear();
  }, []);

  // 1. WebSocket Signaling Connection
  useEffect(() => {
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let isMounted = true;
    let hasPlayedConnectSound = false;
    let wsInstance: WebSocket | null = null;

    const connectWebSocket = () => {
      if (!isMounted) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const hostname = window.location.hostname || 'localhost';
      const host = window.location.host;
      const effectiveRoom = normalizeRoomCode(roomCodeRef.current);

      const queryParams = new URLSearchParams({
        id: self.id,
        name: self.name,
        deviceType: self.type,
        room: effectiveRoom,
      });

      const envWsUrl = import.meta.env.VITE_WS_URL || import.meta.env.VITE_SIGNALING_URL;
      const baseWsUrl = envWsUrl || `${protocol}//${hostname}:8080/ws`;
      const separator = baseWsUrl.includes('?') ? '&' : '?';
      const primaryUrl = `${baseWsUrl}${separator}${queryParams.toString()}`;
      const proxyFallbackUrl = `${protocol}//${host}/ws?${queryParams.toString()}`;

      try {
        wsInstance = new WebSocket(primaryUrl);
      } catch {
        try {
          wsInstance = new WebSocket(proxyFallbackUrl);
        } catch (e) {
          console.error('[Signaling] Failed to construct WebSocket:', e);
        }
      }

      if (!wsInstance) return;
      wsRef.current = wsInstance;

      wsInstance.onopen = () => {
        if (!isMounted) return;
        setIsConnected(true);
        if (!hasPlayedConnectSound) {
          playConnectSound();
          hasPlayedConnectSound = true;
        }
      };

      wsInstance.onclose = () => {
        if (!isMounted) return;
        setIsConnected(false);
        reconnectTimeout = setTimeout(connectWebSocket, 2000);
      };

      wsInstance.onerror = () => {
        if (!envWsUrl && wsInstance && !wsInstance.url.includes(host) && host) {
          try {
            const fallbackWs = new WebSocket(proxyFallbackUrl);
            wsRef.current = fallbackWs;
            fallbackWs.onopen = wsInstance.onopen;
            fallbackWs.onclose = wsInstance.onclose;
            fallbackWs.onerror = () => fallbackWs.close();
            fallbackWs.onmessage = wsInstance.onmessage;
            return;
          } catch {
            // Fall through to close
          }
        }
        if (wsInstance) wsInstance.close();
      };

      wsInstance.onmessage = async (event) => {
        try {
          const lines = String(event.data).split('\n').filter(Boolean);
          for (const line of lines) {
            const env: SignalingMessage = JSON.parse(line);
            await handleSignalingEnvelope(env);
          }
        } catch (err) {
          console.error('[Signaling] Parse error:', err);
        }
      };
    };

    connectWebSocket();

    const pingInterval = setInterval(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 15000);

    return () => {
      isMounted = false;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      clearInterval(pingInterval);
      if (wsRef.current) wsRef.current.close();
      closeAllPeerConnections();
    };
  }, [self.id, self.name, self.type, roomCode, closeAllPeerConnections]);

  // 2. Handle Incoming Signaling Envelopes
  const handleSignalingEnvelope = async (env: SignalingMessage) => {
    switch (env.type) {
      case 'peer-list': {
        const payload = env.payload;
        if (payload?.roomCode) {
          const normalized = normalizeRoomCode(payload.roomCode);
          setRoomCode(normalized);
          setIsCustomRoom(normalized !== DEFAULT_STUDIO_ROOM);
        }
        if (payload?.peers) {
          const selfPeer = payload.peers.find((p: Peer) => p.id === self.id);
          if (selfPeer?.ipAddress || selfPeer?.ip) {
            setMyIP(selfPeer.ipAddress || selfPeer.ip || '');
          }
          const otherPeers = payload.peers.filter((p: Peer) => p.id !== self.id);
          setPeers(otherPeers);
        }
        break;
      }

      case 'consent-request': {
        const { transferId, metadata, senderName, batchCount, totalBatchSize } = env.payload;
        setPendingConsent({
          transferId,
          senderId: env.from!,
          senderName: senderName || 'Studio Device',
          metadata,
          batchCount,
          totalBatchSize,
        });
        break;
      }

      case 'consent-response': {
        const { transferId, accepted } = env.payload;
        const queued = pendingFilesToSend.current.get(transferId);
        if (!queued) return;

        if (accepted) {
          playTransferStartSound();
          updateTransfer(transferId, (t) => ({ ...t, status: 'in_progress', startTime: Date.now() }));
          await initiateBatchSend(transferId, queued.items, queued.targetPeerId);
        } else {
          updateTransfer(transferId, (t) => ({ ...t, status: 'rejected', error: 'Declined by recipient' }));
          recordToLedger({
            id: transferId,
            fileName: queued.items[0]?.file.name || 'Files',
            fileSize: queued.items.reduce((a, b) => a + b.file.size, 0),
            direction: 'sending',
            peerName: queued.targetPeerName,
            timestamp: Date.now(),
            status: 'rejected',
          });
          pendingFilesToSend.current.delete(transferId);
        }
        break;
      }

      case 'offer': {
        if (!env.from) return;
        const pc = getOrCreatePeerConnection(env.from);
        await pc.setRemoteDescription(new RTCSessionDescription(env.payload));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendEnvelope({
          type: 'answer',
          to: env.from,
          payload: answer,
        });
        break;
      }

      case 'answer': {
        if (!env.from) return;
        const pc = peerConnections.current.get(env.from);
        if (pc) {
          await pc.setRemoteDescription(new RTCSessionDescription(env.payload));
        }
        break;
      }

      case 'candidate': {
        if (!env.from || !env.payload) return;
        const pc = peerConnections.current.get(env.from);
        if (pc) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(env.payload));
          } catch (e) {
            console.error('[WebRTC] ICE candidate error', e);
          }
        }
        break;
      }

      case 'encrypted-secret': {
        if (env.payload?.encrypted) {
          playSecretSound();
          const newSecret: SecretNote = {
            id:
              env.payload.id ||
              (crypto.randomUUID ? crypto.randomUUID() : 'sec-' + Math.random().toString(36).substring(2, 9)),
            senderName: env.payload.senderName || 'Studio Peer',
            encrypted: env.payload.encrypted,
            timestamp: Date.now(),
            status: 'locked',
          };
          setSecretNotes((prev) => [newSecret, ...prev.filter((n) => n.id !== newSecret.id)]);
        }
        break;
      }
    }
  };

  // 3. Initialize RTCPeerConnection
  const getOrCreatePeerConnection = (targetPeerId: string): RTCPeerConnection => {
    let pc = peerConnections.current.get(targetPeerId);
    if (pc && pc.signalingState !== 'closed' && pc.connectionState !== 'failed') {
      return pc;
    }

    pc = new RTCPeerConnection(ICE_SERVERS);
    peerConnections.current.set(targetPeerId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendEnvelope({
          type: 'candidate',
          to: targetPeerId,
          payload: event.candidate,
        });
      }
    };

    pc.ondatachannel = (event) => {
      const channel = event.channel;
      setupDataChannelEvents(channel, targetPeerId);
      dataChannels.current.set(targetPeerId, channel);
    };

    return pc;
  };

  // Ensure an open RTCDataChannel to targetPeerId
  const ensureOpenDataChannel = async (targetPeerId: string): Promise<RTCDataChannel> => {
    const existing = dataChannels.current.get(targetPeerId);
    if (existing && existing.readyState === 'open') {
      return existing;
    }

    let channel = existing;
    if (!channel || channel.readyState === 'closing' || channel.readyState === 'closed') {
      const pc = getOrCreatePeerConnection(targetPeerId);
      channel = pc.createDataChannel('courier-stream', { ordered: true });
      channel.binaryType = 'arraybuffer';
      channel.bufferedAmountLowThreshold = LOW_BUFFERED_THRESHOLD;
      setupDataChannelEvents(channel, targetPeerId);
      dataChannels.current.set(targetPeerId, channel);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendEnvelope({
        type: 'offer',
        to: targetPeerId,
        payload: offer,
      });
    }

    const activeChannel = channel;
    await new Promise<void>((resolve, reject) => {
      if (activeChannel.readyState === 'open') return resolve();
      const timeout = setTimeout(() => {
        activeChannel.removeEventListener('open', onOpen);
        reject(new Error('DataChannel connection timeout'));
      }, 15000);
      const onOpen = () => {
        clearTimeout(timeout);
        activeChannel.removeEventListener('open', onOpen);
        resolve();
      };
      activeChannel.addEventListener('open', onOpen);
    });

    return activeChannel;
  };

  // 4. Setup DataChannel Listeners
  const setupDataChannelEvents = (channel: RTCDataChannel, peerId: string) => {
    channel.binaryType = 'arraybuffer';
    channel.bufferedAmountLowThreshold = LOW_BUFFERED_THRESHOLD;

    channel.onopen = () => {
      console.log(`[DataChannel] Open with peer: ${peerId}`);
    };

    channel.onmessage = (event) => {
      if (typeof event.data === 'string') {
        try {
          const control = JSON.parse(event.data);
          handleDataChannelControl(control, peerId);
        } catch (e) {
          console.error('[DataChannel] Control frame parse error', e);
        }
      } else if (event.data instanceof ArrayBuffer) {
        handleIncomingChunk(event.data, peerId);
      }
    };
  };

  // 5. Handle Control Headers & Encrypted Notes over DataChannel
  const handleDataChannelControl = (control: any, peerId: string) => {
    if (control.type === 'encrypted-secret' && control.encrypted) {
      playSecretSound();
      const peer = peersRef.current.find((p) => p.id === peerId);
      const newSecret: SecretNote = {
        id:
          control.id ||
          (crypto.randomUUID ? crypto.randomUUID() : 'sec-' + Math.random().toString(36).substring(2, 9)),
        senderName: control.senderName || peer?.deviceName || 'Studio Peer',
        encrypted: control.encrypted,
        timestamp: Date.now(),
        status: 'locked',
      };
      setSecretNotes((prev) => [newSecret, ...prev.filter((n) => n.id !== newSecret.id)]);
      return;
    }

    if (control.type === 'start' || control.type === 'file-start' || control.type === 'file-meta') {
      const transferId =
        control.id ||
        control.fileId ||
        control.metadata?.id ||
        (crypto.randomUUID ? crypto.randomUUID() : 'tx-' + Math.random().toString(36).substring(2, 9));
      const fileName = control.name || control.metadata?.name || 'media-beam';
      const fileSize = control.size || control.metadata?.size || 0;
      const mimeType =
        control.mimeType || control.type_mime || control.metadata?.type || 'application/octet-stream';

      const metadata: FileMetadata = {
        id: transferId,
        name: fileName,
        relativePath: control.metadata?.relativePath || fileName,
        size: fileSize,
        type: mimeType,
        chunkCount: Math.ceil(fileSize / CHUNK_SIZE),
        chunkSize: CHUNK_SIZE,
      };

      const peer = peersRef.current.find((p) => p.id === peerId);
      playTransferStartSound();

      receivingBuffers.current.set(transferId, {
        metadata,
        senderId: peerId,
        senderName: peer?.deviceName || 'Studio Device',
        chunks: [],
        receivedBytes: 0,
        startTime: Date.now(),
        lastCalcTime: Date.now(),
        lastCalcBytes: 0,
      });

      setActiveTransfers((prev) => {
        const next = new Map(prev);
        next.set(transferId, {
          id: transferId,
          peerId,
          peerName: peer?.deviceName || 'Studio Device',
          fileName: metadata.name,
          relativePath: metadata.relativePath,
          fileSize: metadata.size,
          fileType: metadata.type,
          direction: 'receiving',
          progress: 0,
          bytesTransferred: 0,
          speedMbps: 0,
          timeRemainingSeconds: 0,
          status: 'in_progress',
          startTime: Date.now(),
        });
        return next;
      });
    } else if (control.type === 'done' || control.type === 'file-complete') {
      const transferId = control.id || control.fileId;
      if (transferId) {
        finalizeReceivedFile(transferId);
      } else {
        for (const [id, buf] of receivingBuffers.current.entries()) {
          if (buf.senderId === peerId) {
            finalizeReceivedFile(id);
            break;
          }
        }
      }
    }
  };

  // 6. Accumulate Incoming 64KB Binary Chunks
  const handleIncomingChunk = (chunk: ArrayBuffer, peerId: string) => {
    for (const [transferId, buf] of receivingBuffers.current.entries()) {
      if (buf.senderId === peerId) {
        buf.chunks.push(chunk);
        buf.receivedBytes += chunk.byteLength;

        const now = Date.now();
        const totalProgress = Math.min(100, Math.round((buf.receivedBytes / (buf.metadata.size || 1)) * 100));

        let speedMbps = 0;
        let timeRemaining = 0;
        if (now - buf.lastCalcTime > 250) {
          const deltaBytes = buf.receivedBytes - buf.lastCalcBytes;
          const deltaTime = (now - buf.lastCalcTime) / 1000;
          speedMbps = deltaBytes / (1024 * 1024) / (deltaTime || 1);
          const remainingBytes = buf.metadata.size - buf.receivedBytes;
          timeRemaining = speedMbps > 0 ? remainingBytes / (1024 * 1024) / speedMbps : 0;
          buf.lastCalcTime = now;
          buf.lastCalcBytes = buf.receivedBytes;
        }

        updateTransfer(transferId, (t) => ({
          ...t,
          progress: totalProgress,
          bytesTransferred: buf.receivedBytes,
          speedMbps: speedMbps || t.speedMbps,
          timeRemainingSeconds: timeRemaining || t.timeRemainingSeconds,
        }));

        if (buf.metadata.size > 0 && buf.receivedBytes >= buf.metadata.size) {
          finalizeReceivedFile(transferId);
        }
        break;
      }
    }
  };

  // 7. Receiver Auto-Save & Cleanup
  const finalizeReceivedFile = (transferId: string) => {
    const buf = receivingBuffers.current.get(transferId);
    if (!buf) return;

    playTransferCompleteSound();

    const blob = new Blob(buf.chunks, { type: buf.metadata.type || 'application/octet-stream' });
    buf.chunks.length = 0; // Release chunk array references immediately
    const downloadUrl = URL.createObjectURL(blob);
    const durationMs = Date.now() - buf.startTime;
    const finalSpeed = durationMs > 0 ? buf.metadata.size / (1024 * 1024) / (durationMs / 1000) : 0;

    const receivedItem: ReceivedFile = {
      id: transferId,
      name: buf.metadata.name,
      size: buf.metadata.size,
      type: buf.metadata.type || 'application/octet-stream',
      blob,
      downloadUrl,
      senderName: buf.senderName,
      timestamp: Date.now(),
    };
    setReceivedFiles((prev) => [receivedItem, ...prev]);

    try {
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = buf.metadata.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e) {
      console.warn('[Download] Auto-save blocked by browser policy; available in drawer:', e);
    }

    updateTransfer(transferId, (t) => ({
      ...t,
      progress: 100,
      bytesTransferred: buf.metadata.size,
      status: 'completed',
    }));

    recordToLedger({
      id: transferId,
      fileName: buf.metadata.name,
      fileSize: buf.metadata.size,
      direction: 'receiving',
      peerName: buf.senderName,
      timestamp: Date.now(),
      durationMs,
      speedMbps: finalSpeed,
      status: 'completed',
    });

    receivingBuffers.current.delete(transferId);
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 180000);
  };

  // 8. Initiate Consent-Gated File / Batch Transfer
  const sendFiles = async (targetPeerId: string, items: FileItem[]) => {
    if (items.length === 0) return;

    const transferId = crypto.randomUUID
      ? crypto.randomUUID()
      : 'tx-' + Math.random().toString(36).substring(2, 9);
    const targetPeer = peersRef.current.find((p) => p.id === targetPeerId);
    const targetPeerName = targetPeer?.deviceName || 'Studio Peer';

    pendingFilesToSend.current.set(transferId, { items, targetPeerId, targetPeerName });

    const totalBatchSize = items.reduce((acc, curr) => acc + curr.file.size, 0);
    const firstItem = items[0];

    const metadata: FileMetadata = {
      id: transferId,
      name: items.length > 1 ? `${firstItem.file.name} (+${items.length - 1} files)` : firstItem.file.name,
      relativePath: firstItem.relativePath,
      size: totalBatchSize,
      type: resolveMimeType(firstItem.file),
      chunkCount: Math.ceil(totalBatchSize / CHUNK_SIZE),
      chunkSize: CHUNK_SIZE,
    };

    setActiveTransfers((prev) => {
      const next = new Map(prev);
      next.set(transferId, {
        id: transferId,
        peerId: targetPeerId,
        peerName: targetPeerName,
        fileName: metadata.name,
        relativePath: metadata.relativePath,
        fileSize: totalBatchSize,
        fileType: metadata.type,
        direction: 'sending',
        progress: 0,
        bytesTransferred: 0,
        speedMbps: 0,
        timeRemainingSeconds: 0,
        status: 'pending_consent',
      });
      return next;
    });

    sendEnvelope({
      type: 'consent-request',
      to: targetPeerId,
      payload: {
        transferId,
        senderName: self.name,
        metadata,
        batchCount: items.length,
        totalBatchSize,
      },
    });
  };

  // Direct auto-stream (used by 6-digit PIN rooms once receiver joins)
  const sendFilesDirect = async (targetPeerId: string, items: FileItem[]) => {
    if (items.length === 0) return;

    const transferId = crypto.randomUUID
      ? crypto.randomUUID()
      : 'tx-' + Math.random().toString(36).substring(2, 9);
    const targetPeer = peersRef.current.find((p) => p.id === targetPeerId);
    const targetPeerName = targetPeer?.deviceName || 'Studio Peer';
    const totalBatchSize = items.reduce((acc, curr) => acc + curr.file.size, 0);
    const firstItem = items[0];

    const metadata: FileMetadata = {
      id: transferId,
      name: items.length > 1 ? `${firstItem.file.name} (+${items.length - 1} files)` : firstItem.file.name,
      relativePath: firstItem.relativePath,
      size: totalBatchSize,
      type: resolveMimeType(firstItem.file),
      chunkCount: Math.ceil(totalBatchSize / CHUNK_SIZE),
      chunkSize: CHUNK_SIZE,
    };

    playTransferStartSound();
    setActiveTransfers((prev) => {
      const next = new Map(prev);
      next.set(transferId, {
        id: transferId,
        peerId: targetPeerId,
        peerName: targetPeerName,
        fileName: metadata.name,
        relativePath: metadata.relativePath,
        fileSize: totalBatchSize,
        fileType: metadata.type,
        direction: 'sending',
        progress: 0,
        bytesTransferred: 0,
        speedMbps: 0,
        timeRemainingSeconds: 0,
        status: 'in_progress',
        startTime: Date.now(),
      });
      return next;
    });

    await initiateBatchSend(transferId, items, targetPeerId);
  };

  // 9. 64KB Chunking + 8MB Backpressure Flow Control
  const initiateBatchSend = async (transferId: string, items: FileItem[], targetPeerId: string) => {
    const totalBatchSize = items.reduce((acc, curr) => acc + curr.file.size, 0);
    const firstItem = items[0];
    const mimeType = resolveMimeType(firstItem.file);

    const metadata: FileMetadata = {
      id: transferId,
      name: items.length > 1 ? `${firstItem.file.name} (+${items.length - 1} files)` : firstItem.file.name,
      relativePath: firstItem.relativePath,
      size: totalBatchSize,
      type: mimeType,
      chunkCount: Math.ceil(totalBatchSize / CHUNK_SIZE),
      chunkSize: CHUNK_SIZE,
    };

    const targetPeer = peersRef.current.find((p) => p.id === targetPeerId);
    const peerName = targetPeer?.deviceName || 'Studio Peer';

    try {
      const dc = await ensureOpenDataChannel(targetPeerId);

      // Send JSON header first: { type: "start", name, size, mimeType }
      dc.send(
        JSON.stringify({
          type: 'start',
          id: transferId,
          name: metadata.name,
          size: metadata.size,
          mimeType,
          metadata,
        })
      );

      const startTime = Date.now();
      let overallOffset = 0;
      let lastCalcTime = Date.now();
      let lastCalcOffset = 0;

      for (const item of items) {
        let fileOffset = 0;
        while (fileOffset < item.file.size) {
          // Pause when bufferedAmount > 8MB and resume on onbufferedamountlow
          if (dc.bufferedAmount > MAX_BUFFERED_AMOUNT) {
            await new Promise<void>((resolve) => {
              dc.onbufferedamountlow = () => {
                dc.onbufferedamountlow = null;
                resolve();
              };
            });
          }

          const slice = item.file.slice(fileOffset, fileOffset + CHUNK_SIZE);
          const buffer = await slice.arrayBuffer();
          dc.send(buffer);
          fileOffset += buffer.byteLength;
          overallOffset += buffer.byteLength;

          const now = Date.now();
          if (now - lastCalcTime > 250 || overallOffset >= totalBatchSize) {
            const deltaBytes = overallOffset - lastCalcOffset;
            const deltaTime = (now - lastCalcTime) / 1000;
            const speedMbps = deltaBytes / (1024 * 1024) / (deltaTime || 1);
            const remainingBytes = totalBatchSize - overallOffset;
            const timeRemaining = speedMbps > 0 ? remainingBytes / (1024 * 1024) / speedMbps : 0;

            lastCalcTime = now;
            lastCalcOffset = overallOffset;

            updateTransfer(transferId, (t) => ({
              ...t,
              progress: Math.min(100, Math.round((overallOffset / (totalBatchSize || 1)) * 100)),
              bytesTransferred: overallOffset,
              speedMbps,
              timeRemainingSeconds: timeRemaining,
            }));
          }
        }
      }

      dc.send(JSON.stringify({ type: 'done', id: transferId, fileId: transferId }));
      playTransferCompleteSound();

      const totalDurationMs = Date.now() - startTime;
      const finalSpeed = totalDurationMs > 0 ? totalBatchSize / (1024 * 1024) / (totalDurationMs / 1000) : 0;

      updateTransfer(transferId, (t) => ({
        ...t,
        progress: 100,
        bytesTransferred: totalBatchSize,
        status: 'completed',
      }));

      recordToLedger({
        id: transferId,
        fileName: metadata.name,
        fileSize: totalBatchSize,
        direction: 'sending',
        peerName,
        timestamp: Date.now(),
        durationMs: totalDurationMs,
        speedMbps: finalSpeed,
        status: 'completed',
      });
    } catch (err: any) {
      console.error('[Send] Transfer stream error:', err);
      updateTransfer(transferId, (t) => ({
        ...t,
        status: 'failed',
        error: err?.message || 'DataChannel streaming error',
      }));
      recordToLedger({
        id: transferId,
        fileName: metadata.name,
        fileSize: totalBatchSize,
        direction: 'sending',
        peerName,
        timestamp: Date.now(),
        status: 'failed',
      });
    } finally {
      pendingFilesToSend.current.delete(transferId);
    }
  };

  // 10. Consent Response
  const respondConsent = (transferId: string, accepted: boolean) => {
    if (!pendingConsent || pendingConsent.transferId !== transferId) return;

    sendEnvelope({
      type: 'consent-response',
      to: pendingConsent.senderId,
      payload: {
        transferId,
        accepted,
      },
    });

    setPendingConsent(null);
  };

  // 11. End-to-End Encrypted Secret Note over DataChannel (AES-GCM, zero server persistence)
  const sendSecretNote = async (text: string, passphrase: string, targetPeerId?: string) => {
    if (!text.trim() || !passphrase.trim()) return;

    const encrypted: EncryptedPayload = await encryptText(text.trim(), passphrase.trim());
    const notePacket = {
      type: 'encrypted-secret',
      id: crypto.randomUUID
        ? crypto.randomUUID()
        : 'sec-' + Math.random().toString(36).substring(2, 9),
      senderName: self.name,
      encrypted,
    };

    playSecretSound();

    if (targetPeerId) {
      try {
        const dc = await ensureOpenDataChannel(targetPeerId);
        dc.send(JSON.stringify(notePacket));
        return;
      } catch {
        sendEnvelope({
          type: 'encrypted-secret',
          to: targetPeerId,
          roomCode: roomCodeRef.current || DEFAULT_STUDIO_ROOM,
          payload: notePacket,
        });
        return;
      }
    }

    // Room-wide broadcast: prefer open DataChannels, fallback to signaling envelope
    const targets = peersRef.current.filter((p) => !p.id.startsWith('sim-'));
    if (targets.length > 0) {
      await Promise.all(
        targets.map(async (peer) => {
          try {
            const dc = await ensureOpenDataChannel(peer.id);
            dc.send(JSON.stringify(notePacket));
          } catch {
            sendEnvelope({
              type: 'encrypted-secret',
              to: peer.id,
              roomCode: roomCodeRef.current || DEFAULT_STUDIO_ROOM,
              payload: notePacket,
            });
          }
        })
      );
    } else {
      sendEnvelope({
        type: 'encrypted-secret',
        roomCode: roomCodeRef.current || DEFAULT_STUDIO_ROOM,
        payload: notePacket,
      });
    }
  };

  // 12. Decrypt Received Secret Note Locally
  const decryptSecretNote = async (noteId: string, passphrase: string): Promise<boolean> => {
    const note = secretNotes.find((n) => n.id === noteId);
    if (!note) return false;

    try {
      const plaintext = await decryptText(note.encrypted, passphrase);
      playSecretSound();
      setSecretNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, decryptedText: plaintext, status: 'decrypted' } : n))
      );
      return true;
    } catch {
      setSecretNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, status: 'failed' } : n))
      );
      return false;
    }
  };

  // 13. Room Switching API: joinCodeRoom(code) & leaveCodeRoom()
  const joinCodeRoom = useCallback(
    (code: string) => {
      const cleanPin = code.trim().replace(/^#/, '').toUpperCase();
      if (!cleanPin) return;
      const formattedRoom = cleanPin.startsWith('CODE-') || cleanPin === DEFAULT_STUDIO_ROOM
        ? cleanPin
        : `CODE-${cleanPin}`;

      closeAllPeerConnections();
      localStorage.setItem('lan_courier_room_code', formattedRoom);
      setRoomCode(formattedRoom);
      setIsCustomRoom(formattedRoom !== DEFAULT_STUDIO_ROOM);
      sendEnvelope({
        type: 'join-custom-room',
        payload: { roomCode: formattedRoom },
      });
    },
    [closeAllPeerConnections, sendEnvelope]
  );

  const leaveCodeRoom = useCallback(() => {
    closeAllPeerConnections();
    localStorage.removeItem('lan_courier_room_code');
    setIsCustomRoom(false);
    setRoomCode(DEFAULT_STUDIO_ROOM);
    sendEnvelope({
      type: 'join-custom-room',
      payload: { roomCode: DEFAULT_STUDIO_ROOM },
    });
  }, [closeAllPeerConnections, sendEnvelope]);

  // 14. Simulate Peer for Local Testing
  const simulatePeer = () => {
    const mockId = 'sim-' + Math.random().toString(36).substring(2, 7);
    const mockNames = [
      'Studio iPad Pro (M4)',
      'iPhone 16 Pro Max',
      'Editorial MacBook M3',
      'Sony Cinema Rig',
    ];
    const mockName = mockNames[Math.floor(Math.random() * mockNames.length)];
    const mockType = mockName.includes('iPhone')
      ? 'mobile'
      : mockName.includes('iPad')
      ? 'tablet'
      : 'desktop';
    const mockPeer: Peer = {
      id: mockId,
      deviceName: mockName,
      deviceType: mockType as any,
      ipAddress: myIP || '192.168.1.142',
      ip: myIP || '192.168.1.142',
    };
    setPeers((prev) => [mockPeer, ...prev.filter((p) => p.id !== mockId)]);
  };

  const updateDeviceName = (newName: string) => {
    if (!newName.trim()) return;
    localStorage.setItem('lan_courier_peer_name', newName.trim());
    setSelf((prev) => ({ ...prev, name: newName.trim() }));
  };

  const dismissReceivedFile = (id: string) => {
    setReceivedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const clearTransferLedger = () => {
    setTransferLedger([]);
    localStorage.removeItem('lan_courier_ledger');
  };

  return {
    self,
    myIP,
    peers,
    roomCode: roomCode || DEFAULT_STUDIO_ROOM,
    isCustomRoom,
    isConnected,
    activeTransfers: Array.from(activeTransfers.values()),
    pendingConsent,
    secretNotes,
    receivedFiles,
    transferLedger,
    clearTransferLedger,
    dismissReceivedFile,
    sendFiles,
    sendFilesDirect,
    respondConsent,
    sendSecretNote,
    decryptSecretNote,
    joinCodeRoom,
    leaveCodeRoom,
    joinCustomRoom: joinCodeRoom,
    resetToSubnetRoom: leaveCodeRoom,
    simulatePeer,
    updateDeviceName,
  };
}
