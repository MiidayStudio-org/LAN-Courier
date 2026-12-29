import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { useWebRTC } from './hooks/useWebRTC';
import { TransferModal } from './components/TransferModal';
import { ReceivedFilesDrawer } from './components/ReceivedFilesDrawer';
import { LensCursor } from './components/LensCursor';
import { getPeerTheme, formatBytes } from './utils/names';
import { FileItem, parseDroppedItems } from './utils/fileTree';
import {
  QrCode,
  KeyRound,
  Lock,
  Unlock,
  UploadCloud,
  Edit2,
  Check,
  X,
  Copy,
  RefreshCw,
  Upload,
  Download,
  ArrowUpRight,
  ArrowDownLeft,
  Sparkles,
  Share2,
  Laptop,
  Smartphone,
  Tablet,
  Key,
  ShieldAlert,
  Radio,
  Wifi,
  FileText,
  ExternalLink,
  Send,
} from 'lucide-react';

export function App() {
  const {
    self,
    myIP,
    peers,
    roomCode,
    isCustomRoom,
    isConnected,
    activeTransfers,
    pendingConsent,
    secretNotes,
    receivedFiles,
    dismissReceivedFile,
    sendFiles,
    sendFilesDirect,
    respondConsent,
    sendSecretNote,
    decryptSecretNote,
    joinCodeRoom,
    leaveCodeRoom,
    simulatePeer,
    updateDeviceName,
  } = useWebRTC();

  // Sound toggle state synced with audio.ts
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    return localStorage.getItem('courier_sound_muted') !== 'true';
  });

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    localStorage.setItem('courier_sound_muted', next ? 'false' : 'true');
  };

  // Graceful fallback if /studio-room.png is missing
  const [bgFailed, setBgFailed] = useState(false);

  // Per-object hover state & optional cutout image availability
  type ObjectId = 'crt' | 'qr' | 'vault' | 'stage' | 'pin';
  const [hoveredObject, setHoveredObject] = useState<ObjectId | null>(null);
  const [failedCutouts, setFailedCutouts] = useState<Record<string, boolean>>({});

  const roomObjects: Array<{
    id: ObjectId;
    label: string;
    subtitle: string;
    cutoutSrc: string;
    box: { x: number; y: number; width: number; height: number; rx: number };
  }> = [
    {
      id: 'crt',
      label: 'FLIP THROUGH THE PEERS',
      subtitle: "Someone left it on. I wonder what's beaming.",
      cutoutSrc: '/objects/tv.webp',
      box: { x: 797, y: 405, width: 326, height: 259, rx: 28 },
    },
    {
      id: 'qr',
      label: 'SCAN QR TO PAIR',
      subtitle: 'Pair your phone over Wi-Fi. Instant camera link.',
      cutoutSrc: '/objects/shelf-left.webp',
      box: { x: 67, y: 65, width: 326, height: 259, rx: 22 },
    },
    {
      id: 'vault',
      label: 'OPEN SECRET VAULT',
      subtitle: 'Encrypted with AES-GCM. Only the receiver can read it.',
      cutoutSrc: '/objects/vault.webp',
      box: { x: 1219, y: 184, width: 250, height: 151, rx: 20 },
    },
    {
      id: 'stage',
      label: 'STAGE 4K VIDEO',
      subtitle: 'A cassette deck. Ready to stream 4K video directly.',
      cutoutSrc: '/objects/cassette.webp',
      box: { x: 1498, y: 216, width: 192, height: 119, rx: 16 },
    },
    {
      id: 'pin',
      label: 'ENTER 6-DIGIT PIN',
      subtitle: 'Send across any network using a 6-digit PIN code.',
      cutoutSrc: '/objects/lamp.webp',
      box: { x: 1622, y: 259, width: 221, height: 216, rx: 28 },
    },
  ];

  const triggerObjectAction = (id: ObjectId) => {
    markVisited(id);
    if (id === 'crt') setIsRadarOpen(true);
    else if (id === 'qr') setIsQrOpen(true);
    else if (id === 'vault') setIsVaultOpen(true);
    else if (id === 'stage') stageInputRef.current?.click();
    else if (id === 'pin') setIsPinOpen(true);
  };

  // Cycling top-center status text every 3.5s
  const [statusIndex, setStatusIndex] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => {
      setStatusIndex((prev) => (prev + 1) % 3);
    }, 3500);
    return () => clearInterval(interval);
  }, []);

  // Left-edge live normalized mouse telemetry (000-100) without moving background
  const [coords, setCoords] = useState({ x: '050', y: '050' });
  const handleTelemetryMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const ny = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    setCoords({
      x: String(nx).padStart(3, '0'),
      y: String(ny).padStart(3, '0'),
    });
  };

  // Visited stations discovery counter
  const [visited, setVisited] = useState<Set<string>>(() => new Set());
  const markVisited = (station: string) => {
    setVisited((prev) => {
      if (prev.has(station)) return prev;
      const next = new Set(prev);
      next.add(station);
      return next;
    });
  };

  // Host device inline rename
  const [isEditingName, setIsEditingName] = useState(false);
  const [customName, setCustomName] = useState(self.name);

  // Staged media & drag state
  const [stagedFiles, setStagedFiles] = useState<FileItem[]>([]);
  const [isCanvasDragOver, setIsCanvasDragOver] = useState(false);
  const [activeHoverPeerId, setActiveHoverPeerId] = useState<string | null>(null);
  const [activeHint, setActiveHint] = useState<string | null>(null);

  // Modal & Drawer states
  const [isRadarOpen, setIsRadarOpen] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [copiedQrUrl, setCopiedQrUrl] = useState(false);

  const [isPinOpen, setIsPinOpen] = useState(false);
  const [pinTab, setPinTab] = useState<'send' | 'receive'>('send');
  const [generatedPin, setGeneratedPin] = useState('');
  const [receivePin, setReceivePin] = useState('');
  const [pinQueuedFiles, setPinQueuedFiles] = useState<FileItem[]>([]);
  const [hasStreamedPin, setHasStreamedPin] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);

  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [notePassphrase, setNotePassphrase] = useState('');
  const [noteTargetPeerId, setNoteTargetPeerId] = useState('');
  const [decryptPassphrases, setDecryptPassphrases] = useState<Record<string, string>>({});
  const [copiedSecretId, setCopiedSecretId] = useState<string | null>(null);

  const stageInputRef = useRef<HTMLInputElement>(null);
  const pinFileInputRef = useRef<HTMLInputElement>(null);
  const peerFileInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  // Auto-stream queued files once a receiver joins CODE-XXXXXX
  useEffect(() => {
    if (
      pinTab === 'send' &&
      generatedPin &&
      pinQueuedFiles.length > 0 &&
      !hasStreamedPin &&
      roomCode === `CODE-${generatedPin}` &&
      peers.length > 0
    ) {
      const receiver = peers.find((p) => !p.id.startsWith('sim-')) || peers[0];
      if (receiver) {
        setHasStreamedPin(true);
        sendFilesDirect(receiver.id, pinQueuedFiles).then(() => {
          setIsPinOpen(false);
        });
      }
    }
  }, [pinTab, generatedPin, pinQueuedFiles, hasStreamedPin, roomCode, peers, sendFilesDirect]);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (customName.trim()) {
      updateDeviceName(customName.trim());
      setIsEditingName(false);
    }
  };

  const handleStageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const items: FileItem[] = Array.from(e.target.files).map((f) => ({
        file: f,
        relativePath: f.name,
      }));
      setStagedFiles(items);
      setIsRadarOpen(true);
      e.target.value = '';
    }
  };

  const handleGlobalDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsCanvasDragOver(false);
    setActiveHoverPeerId(null);
    const items = await parseDroppedItems(e.dataTransfer);
    if (items.length > 0) {
      if (activeHoverPeerId) {
        sendFiles(activeHoverPeerId, items);
      } else if (peers.length === 1) {
        sendFiles(peers[0].id, items);
      } else {
        setStagedFiles(items);
        setIsRadarOpen(true);
      }
    }
  };

  const handlePeerClick = (peerId: string) => {
    if (stagedFiles.length > 0) {
      sendFiles(peerId, stagedFiles);
      setStagedFiles([]);
      return;
    }
    const input = peerFileInputRefs.current.get(peerId);
    if (input) input.click();
  };

  const handlePeerFileSelect = (peerId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const items: FileItem[] = Array.from(e.target.files).map((f) => ({
        file: f,
        relativePath: f.name,
      }));
      sendFiles(peerId, items);
      e.target.value = '';
    }
  };

  // 6-Digit PIN Handlers
  const generateSixDigitPin = () => String(Math.floor(100000 + Math.random() * 900000));

  const handlePinFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const items: FileItem[] = Array.from(e.target.files).map((f) => ({
        file: f,
        relativePath: f.name,
      }));
      setPinQueuedFiles(items);
      const pin = generateSixDigitPin();
      setGeneratedPin(pin);
      setHasStreamedPin(false);
      joinCodeRoom(`CODE-${pin}`);
      e.target.value = '';
    }
  };

  const handleJoinReceivePin = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = receivePin.replace(/\D/g, '').slice(0, 6);
    if (digits.length === 6) {
      joinCodeRoom(`CODE-${digits}`);
      setIsPinOpen(false);
    }
  };

  // Secret Vault Handlers
  const handleSendSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim() || !notePassphrase.trim()) return;
    await sendSecretNote(noteText, notePassphrase, noteTargetPeerId || undefined);
    setNoteText('');
    setNotePassphrase('');
  };

  const handleDecryptSecret = async (noteId: string) => {
    const pw = decryptPassphrases[noteId];
    if (!pw) return;
    await decryptSecretNote(noteId, pw);
  };

  const getDeviceIcon = (type: string) => {
    switch (type) {
      case 'mobile':
        return <Smartphone className="w-4 h-4" />;
      case 'tablet':
        return <Tablet className="w-4 h-4" />;
      default:
        return <Laptop className="w-4 h-4" />;
    }
  };

  const hostMonogram =
    self.name
      .split(' ')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'WP';

  const displayRoom = roomCode === 'STUDIO-LAN' ? '#STUDIO-LAN' : roomCode;
  const pairUrl = window.location.origin;

  const activeTransfer =
    activeTransfers.find((t) => t.status === 'in_progress') || activeTransfers[0] || null;

  const stagedCaption =
    stagedFiles.length > 0
      ? `Staged "${stagedFiles[0].file.name}"${stagedFiles.length > 1 ? ` (+${stagedFiles.length - 1})` : ''} — click the CRT to beam.`
      : null;

  const narrativeText = activeHint || stagedCaption || 'This room feels oddly familiar.';
  const statusMessages = [
    isConnected ? `MESH ONLINE • ${displayRoom}` : `CONNECTING • ${displayRoom}`,
    'OPEN FOR DIRECT WEBRTC',
    'ZERO CLOUD • AES-GCM VAULT',
  ];

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsCanvasDragOver(true);
      }}
      onDragLeave={() => setIsCanvasDragOver(false)}
      onDrop={handleGlobalDrop}
      className="w-screen h-screen overflow-hidden bg-[#0E0D0C] p-3 sm:p-4 select-none text-white"
    >
      {/* Morphing Magnifying-Glass Lens Cursor */}
      <LensCursor onHintChange={setActiveHint} />

      {/* Framed 100vh Cinema Stage */}
      <div
        onMouseMove={handleTelemetryMove}
        className="relative w-full h-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-[#1A1512] cursor-none"
      >
        {/* Static Locked Background Image (z-0) */}
        {!bgFailed ? (
          <img
            src="/studio-room.png"
            alt="CourierStudio Room"
            onError={() => setBgFailed(true)}
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center z-0"
          />
        ) : (
          <div
            className="pointer-events-none select-none absolute inset-0 w-full h-full z-0"
            style={{
              background: 'radial-gradient(circle at center, #2E221A 0%, #120E0B 100%)',
            }}
          />
        )}

        {/* Subtle Blue Ambient CRT Glow Pulse */}
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.15, 0.3, 0.15] }}
          transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
          style={{
            left: '43%',
            top: '40%',
            width: '12%',
            height: '18%',
            background:
              'radial-gradient(circle at center, rgba(96, 165, 250, 0.65) 0%, rgba(59, 130, 246, 0.15) 60%, transparent 100%)',
          }}
          className="hidden md:block absolute rounded-2xl mix-blend-screen blur-md pointer-events-none z-0"
        />

        {/* Warm Tungsten Lamp Flicker Glow */}
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.08, 0.16, 0.1, 0.15, 0.08] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
          style={{
            left: '84%',
            top: '24%',
            width: '14%',
            height: '22%',
            background:
              'radial-gradient(circle at center, rgba(251, 191, 36, 0.75) 0%, rgba(245, 158, 11, 0.2) 55%, transparent 100%)',
          }}
          className="hidden md:block absolute rounded-full mix-blend-screen blur-lg pointer-events-none z-0"
        />

        {/* Optional Independent Object Cutouts (if present in /objects/*.webp) */}
        {roomObjects.map((obj) =>
          !failedCutouts[obj.id] ? (
            <motion.img
              key={obj.cutoutSrc}
              src={obj.cutoutSrc}
              alt=""
              aria-hidden="true"
              onError={() =>
                setFailedCutouts((prev) => ({ ...prev, [obj.id]: true }))
              }
              animate={{
                scale: hoveredObject === obj.id ? 1.03 : 1,
                filter:
                  hoveredObject === obj.id
                    ? 'brightness(1.08) drop-shadow(0 0 18px rgba(251, 191, 36, 0.35))'
                    : 'brightness(1)',
              }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="hidden md:block pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center z-[1]"
            />
          ) : null
        )}

        {/* Spotlight Dimmer Scrim Layer (isolates hovered object in full brightness) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1920 1080"
          preserveAspectRatio="xMidYMid slice"
          className={`hidden md:block pointer-events-none absolute inset-0 w-full h-full z-[2] transition-opacity duration-200 ${
            hoveredObject ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <defs>
            <filter id="spotlight-blur">
              <feGaussianBlur stdDeviation="10" />
            </filter>
            <mask id="object-spotlight-mask">
              <rect width="1920" height="1080" fill="white" />
              {hoveredObject &&
                (() => {
                  const active = roomObjects.find((o) => o.id === hoveredObject);
                  if (!active) return null;
                  return (
                    <rect
                      x={active.box.x}
                      y={active.box.y}
                      width={active.box.width}
                      height={active.box.height}
                      rx={active.box.rx}
                      fill="black"
                      filter="url(#spotlight-blur)"
                    />
                  );
                })()}
            </mask>
          </defs>
          <rect
            width="1920"
            height="1080"
            fill="rgba(0, 0, 0, 0.32)"
            mask="url(#object-spotlight-mask)"
          />
        </svg>

        {/* Top/Bottom Dark Gradient Scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-b from-black/50 via-transparent to-black/60"
        />

        {/* Top Rail */}
        <header className="absolute top-0 inset-x-0 z-20 px-6 py-4 flex items-center justify-between">
          <div className="font-mono text-xs sm:text-sm font-semibold tracking-[0.22em] uppercase text-white/95 drop-shadow">
            COURIER STUDIO
          </div>

          <div className="hidden sm:flex items-center gap-2 text-[10px] font-mono tracking-[0.18em] uppercase text-white/90">
            <span
              className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                isConnected ? 'bg-emerald-400' : 'bg-rose-400 animate-pulse'
              }`}
            />
            <AnimatePresence mode="wait">
              <motion.span
                key={statusMessages[statusIndex]}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.3 }}
                className="inline-block"
              >
                {statusMessages[statusIndex]}
              </motion.span>
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-3 font-mono text-[10px] tracking-[0.18em] uppercase text-white/90">
            <button
              type="button"
              onClick={() => {
                markVisited('crt');
                setIsRadarOpen(true);
              }}
              data-cursor-label="FLIP THROUGH THE PEERS"
              data-cursor-hint={`Someone left it on. ${peers.length} peer${peers.length === 1 ? '' : 's'} online right now.`}
              className="px-2.5 py-1 rounded-full bg-black/35 hover:bg-white/15 border border-white/15 backdrop-blur-xs transition-colors cursor-none"
            >
              PEERS ({peers.length})
            </button>

            <button
              type="button"
              onClick={toggleSound}
              data-cursor-label={soundEnabled ? 'MUTE UI' : 'ENABLE SOUND'}
              data-cursor-hint={soundEnabled ? 'Mute studio audio.' : 'Enable studio audio.'}
              className="px-2.5 py-1 rounded-full bg-black/35 hover:bg-white/15 border border-white/15 backdrop-blur-xs transition-colors cursor-none"
            >
              {soundEnabled ? 'SOUND ON' : 'SOUND OFF'}
            </button>
          </div>
        </header>

        {/* Active Transfer Progress Bar */}
        <AnimatePresence>
          {activeTransfer && (
            <motion.div
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14, scale: 0.96 }}
              transition={{ duration: 0.22 }}
              className="absolute top-14 left-1/2 -translate-x-1/2 z-30 w-[90%] max-w-md rounded-2xl bg-black/75 backdrop-blur-md border border-white/15 shadow-2xl px-4 py-2.5"
            >
              <div className="flex items-center justify-between gap-3 text-xs mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  {activeTransfer.direction === 'sending' ? (
                    <ArrowUpRight className="w-4 h-4 text-amber-300 flex-shrink-0" />
                  ) : (
                    <ArrowDownLeft className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  )}
                  <span className="font-medium text-white truncate">{activeTransfer.fileName}</span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px] flex-shrink-0">
                  <span className="text-white/60">
                    {activeTransfer.speedMbps > 0
                      ? `${activeTransfer.speedMbps.toFixed(1)} MB/s`
                      : activeTransfer.status === 'completed'
                      ? 'DONE'
                      : 'SYNC'}
                  </span>
                  <span className="font-bold text-amber-200">{activeTransfer.progress}%</span>
                </div>
              </div>
              <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    activeTransfer.status === 'completed' ? 'bg-emerald-400' : 'bg-amber-200'
                  }`}
                  style={{ width: `${Math.max(4, activeTransfer.progress)}%` }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Vertical Rotated Edge Labels */}
        <div
          aria-hidden="true"
          className="hidden md:block absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none z-10"
        >
          <span className="block text-[9px] font-mono tracking-[0.2em] uppercase text-white/40 [writing-mode:vertical-rl] rotate-180">
            X:{coords.x} Y:{coords.y} • 64KB
          </span>
        </div>
        <div
          aria-hidden="true"
          className="hidden md:block absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none z-10"
        >
          <span className="block text-[9px] font-mono tracking-[0.2em] uppercase text-white/40 [writing-mode:vertical-rl]">
            IP: {myIP || 'LOCAL'}
          </span>
        </div>

        {/* 5 Interactive SVG Silhouette Hitboxes (Pixel-Locked to 16:9 Room) */}
        <input
          ref={stageInputRef}
          type="file"
          multiple
          accept="video/*,image/*,application/*"
          onChange={handleStageSelect}
          className="hidden"
        />
        <svg
          viewBox="0 0 1920 1080"
          preserveAspectRatio="xMidYMid slice"
          className="hidden md:block absolute inset-0 w-full h-full z-20 cursor-none"
        >
          {roomObjects.map((obj) => (
            <rect
              key={obj.id}
              x={obj.box.x}
              y={obj.box.y}
              width={obj.box.width}
              height={obj.box.height}
              rx={obj.box.rx}
              fill="transparent"
              stroke="transparent"
              data-cursor-label={obj.label}
              aria-label={obj.label}
              role="button"
              tabIndex={0}
              onMouseEnter={() => {
                setHoveredObject(obj.id);
                markVisited(obj.id);
                setActiveHint(obj.subtitle);
              }}
              onMouseLeave={() => {
                setHoveredObject((prev) => (prev === obj.id ? null : prev));
                setActiveHint(null);
              }}
              onClick={() => triggerObjectAction(obj.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  triggerObjectAction(obj.id);
                }
              }}
              className="cursor-none outline-none"
            />
          ))}
        </svg>

        {/* Mobile Touch Quick-Action Bar (<768px) */}
        <div className="md:hidden absolute bottom-16 inset-x-4 z-20 grid grid-cols-5 gap-1.5">
          <button
            type="button"
            onClick={() => {
              markVisited('crt');
              setIsRadarOpen(true);
            }}
            className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/15 text-[9px] font-mono uppercase text-white"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            <span>Peers</span>
          </button>
          <button
            type="button"
            onClick={() => {
              markVisited('qr');
              setIsQrOpen(true);
            }}
            className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/15 text-[9px] font-mono uppercase text-white"
          >
            <QrCode className="w-3.5 h-3.5 text-amber-200" />
            <span>QR</span>
          </button>
          <button
            type="button"
            onClick={() => {
              markVisited('pin');
              setIsPinOpen(true);
            }}
            className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/15 text-[9px] font-mono uppercase text-white"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-200" />
            <span>PIN</span>
          </button>
          <button
            type="button"
            onClick={() => {
              markVisited('vault');
              setIsVaultOpen(true);
            }}
            className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/15 text-[9px] font-mono uppercase text-white"
          >
            <Lock className="w-3.5 h-3.5 text-amber-200" />
            <span>Vault</span>
          </button>
          <button
            type="button"
            onClick={() => {
              markVisited('stage');
              stageInputRef.current?.click();
            }}
            className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/15 text-[9px] font-mono uppercase text-white"
          >
            <UploadCloud className="w-3.5 h-3.5 text-amber-200" />
            <span>Stage</span>
          </button>
        </div>

        {/* Bottom Rail */}
        <footer className="absolute bottom-0 inset-x-0 z-20 px-6 py-4 flex items-end justify-between">
          <div className="hidden sm:flex flex-col font-mono text-[9px] tracking-[0.2em] uppercase text-white/60 leading-relaxed">
            <span>LOCAL P2P</span>
            <span>DIRECT WEBRTC</span>
          </div>

          <div className="flex-1 flex justify-center px-3 min-w-0">
            <AnimatePresence mode="wait">
              <motion.p
                key={narrativeText}
                initial={{ opacity: 0, filter: 'blur(4px)' }}
                animate={{ opacity: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, filter: 'blur(4px)' }}
                transition={{ duration: 0.25 }}
                className="font-serif italic text-[#F5EFE6] text-sm sm:text-base drop-shadow-md text-center truncate max-w-xl"
              >
                {narrativeText}
              </motion.p>
            </AnimatePresence>
          </div>

          <motion.button
            key={visited.size}
            initial={{ scale: 1 }}
            animate={{ scale: visited.size > 0 ? [1, 1.15, 1] : 1 }}
            transition={{ duration: 0.3 }}
            type="button"
            onClick={() => setIsRadarOpen(true)}
            className="font-mono text-[10px] tracking-[0.18em] uppercase text-white/85 hover:text-white transition-colors flex-shrink-0 cursor-none"
          >
            {visited.size}/5 STATIONS FOUND →
          </motion.button>
        </footer>

        {/* Drag Overlay */}
        {isCanvasDragOver && (
          <div className="absolute inset-0 bg-black/45 backdrop-blur-xs flex items-center justify-center z-30 pointer-events-none">
            <div className="px-5 py-3 rounded-2xl bg-[#1A1512]/90 border border-amber-200/30 shadow-2xl flex items-center gap-3">
              <Upload className="w-5 h-5 text-amber-200 animate-bounce" />
              <span className="font-mono text-xs uppercase tracking-widest text-white">
                Release to beam or stage media
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Normal-Cursor Dark Walnut Frosted Modals */}
      <AnimatePresence>
        {/* 1. Discovered Peers Radar Drawer */}
        {isRadarOpen && (
          <motion.div
            key="radar-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            data-modal="true"
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 cursor-default"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              style={{
                boxShadow:
                  '0 28px 90px rgba(0,0,0,0.75), inset 0 1px 0 rgba(245,239,230,0.06)',
              }}
              className="bg-[#161311]/95 backdrop-blur-xl border border-[#F5EFE6]/12 rounded-2xl text-[#F5EFE6] max-w-lg w-full max-h-[88vh] overflow-hidden flex flex-col relative"
            >
              {/* Compact Header */}
              <div className="px-6 py-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-11 h-11 rounded-xl bg-amber-200/10 border border-amber-200/20 text-amber-200 font-serif text-lg flex items-center justify-center flex-shrink-0">
                    {hostMonogram}
                  </div>
                  <div className="min-w-0 flex-1">
                    {isEditingName ? (
                      <form onSubmit={handleSaveName} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={customName}
                          onChange={(e) => setCustomName(e.target.value)}
                          autoFocus
                          className="px-2.5 py-1 rounded-lg text-xs bg-black/40 border border-white/12 focus:border-amber-200/50 text-[#F5EFE6] outline-none font-mono"
                        />
                        <button
                          type="submit"
                          className="p-1.5 rounded-lg bg-[#F5EFE6] hover:bg-white text-[#14110F] transition"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2">
                        <h3 className="font-serif text-xl font-normal tracking-tight text-[#F5EFE6] truncate">
                          {self.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomName(self.name);
                            setIsEditingName(true);
                          }}
                          className="text-[#F5EFE6]/45 hover:text-[#F5EFE6] p-0.5 transition"
                          title="Rename Device"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-2 mt-1">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#F5EFE6]/50">
                        {myIP || 'Local Mesh'}
                      </span>
                      <span className="text-[#F5EFE6]/25">•</span>
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-200/10 border border-amber-200/20 font-mono text-[10px] uppercase tracking-[0.12em] text-amber-200">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isConnected ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        <span>{displayRoom}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => setIsRadarOpen(false)}
                  className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[#F5EFE6]/70 hover:text-white flex items-center justify-center transition flex-shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Staged File Banner (if present) */}
              {stagedFiles.length > 0 && (
                <div className="mx-6 mb-3 px-3.5 py-2.5 rounded-xl bg-amber-200/10 border border-amber-200/20 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-amber-200 flex-shrink-0" />
                    <span className="font-mono text-[11px] text-amber-100 truncate">
                      Staged: {stagedFiles[0].file.name} (
                      {formatBytes(stagedFiles.reduce((s, f) => s + f.file.size, 0))})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStagedFiles([])}
                    className="font-mono text-[10px] uppercase tracking-wider text-[#F5EFE6]/60 hover:text-rose-300 transition"
                  >
                    Clear
                  </button>
                </div>
              )}

              {/* Section Bar & Refined Actions */}
              <div className="border-t border-[#F5EFE6]/8 px-6 py-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#F5EFE6]/50">
                    DISCOVERED PEERS
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-white/5 border border-[#F5EFE6]/10 font-mono text-[10px] text-[#F5EFE6]/70">
                    {peers.length}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={simulatePeer}
                    className="bg-[#F5EFE6] hover:bg-white text-[#14110F] text-[11px] font-mono font-semibold uppercase tracking-wider px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Simulate Peer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.open(window.location.href, '_blank')}
                    className="bg-white/5 hover:bg-white/10 border border-[#F5EFE6]/12 text-[#F5EFE6]/90 text-[11px] font-mono uppercase tracking-wider px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition"
                  >
                    <Share2 className="w-3 h-3" />
                    <span>2nd Tab</span>
                  </button>
                </div>
              </div>

              {/* Peer List or Recessed Empty State */}
              <div className="overflow-y-auto flex-1">
                {peers.length === 0 ? (
                  <div className="mx-6 mb-5 rounded-xl bg-black/30 border border-[#F5EFE6]/8 py-10 px-6 flex flex-col items-center text-center">
                    <div className="w-12 h-12 rounded-full border border-amber-200/15 flex items-center justify-center">
                      <Wifi className="w-5 h-5 text-amber-200/60" />
                    </div>
                    <h4 className="font-serif text-lg text-[#F5EFE6]/95 mt-4">
                      No peers on {displayRoom} yet
                    </h4>
                    <p className="text-xs text-[#F5EFE6]/45 max-w-sm mt-1.5 leading-relaxed">
                      Open a 2nd tab, scan the QR code from your phone, or spawn a test node.
                    </p>
                  </div>
                ) : (
                  <div className="px-6 pb-5 grid gap-2.5">
                    {peers.map((peer) => {
                      const theme = getPeerTheme(peer.id);
                      return (
                        <div
                          key={peer.id}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setActiveHoverPeerId(peer.id);
                          }}
                          onDragLeave={() => setActiveHoverPeerId(null)}
                          onClick={() => handlePeerClick(peer.id)}
                          className={`rounded-xl p-3.5 flex items-center justify-between gap-3 border cursor-pointer transition ${
                            activeHoverPeerId === peer.id
                              ? 'bg-amber-200/15 border-amber-200/40'
                              : 'bg-white/[0.03] hover:bg-amber-200/[0.06] border-[#F5EFE6]/10 hover:border-amber-200/30'
                          }`}
                        >
                          <input
                            type="file"
                            multiple
                            accept="video/*,image/*,application/*"
                            ref={(el) => {
                              if (el) peerFileInputRefs.current.set(peer.id, el);
                            }}
                            onChange={(e) => handlePeerFileSelect(peer.id, e)}
                            className="hidden"
                          />
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-amber-200/10 border border-amber-200/20 text-amber-200 flex items-center justify-center flex-shrink-0">
                              {getDeviceIcon(peer.deviceType)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-sm font-medium text-[#F5EFE6] truncate">
                                  {peer.deviceName}
                                </p>
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${theme.dot} flex-shrink-0`}
                                />
                              </div>
                              <span className="inline-block mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#F5EFE6]/45">
                                {peer.ipAddress || peer.ip || 'LAN Peer'}
                              </span>
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-[#F5EFE6]/12 text-[#F5EFE6]/85 font-mono text-[10px] uppercase tracking-wider flex-shrink-0">
                            <Send className="w-3 h-3 text-amber-200" />
                            <span>{stagedFiles.length > 0 ? 'Send Staged' : 'Drop file'}</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Grounded Modal Footer */}
              <div className="px-6 py-3 bg-black/25 border-t border-[#F5EFE6]/8 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.14em] text-[#F5EFE6]/40">
                <span>DIRECT WEBRTC • 64KB CHUNKS</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsRadarOpen(false);
                    setIsQrOpen(true);
                  }}
                  className="text-amber-200/80 hover:text-amber-200 transition"
                >
                  Pair via QR →
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* 2. QR Pairing Modal */}
        {isQrOpen && (
          <motion.div
            key="qr-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            data-modal="true"
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 cursor-default"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="bg-[#181310]/95 backdrop-blur-xl border border-[#F5EFE6]/15 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.7)] text-[#F5EFE6] p-6 sm:p-8 max-w-sm w-full relative"
            >
              <button
                onClick={() => setIsQrOpen(false)}
                className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[#F5EFE6]/70 hover:text-white flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3.5 mb-6">
                <div className="w-10 h-10 rounded-xl bg-amber-200/10 border border-amber-200/20 text-amber-200 flex items-center justify-center">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-xl font-normal tracking-tight text-[#F5EFE6]">
                    Pair Phone
                  </h3>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#F5EFE6]/50">
                    Scan from mobile camera on Wi-Fi
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center mb-6">
                <div className="bg-[#F5EFE6] p-3.5 rounded-xl inline-block shadow-lg">
                  <QRCodeSVG
                    value={pairUrl}
                    size={176}
                    level="M"
                    bgColor="#F5EFE6"
                    fgColor="#14110F"
                  />
                </div>
                <p className="mt-3.5 font-mono text-[11px] text-[#F5EFE6]/60 truncate max-w-[260px]">
                  {pairUrl}
                </p>
              </div>

              <div className="flex gap-2.5">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(pairUrl);
                    setCopiedQrUrl(true);
                    setTimeout(() => setCopiedQrUrl(false), 2000);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 bg-[#F5EFE6] hover:bg-white text-[#14110F] font-mono text-xs font-semibold uppercase tracking-wider rounded-xl py-2.5 transition"
                >
                  {copiedQrUrl ? (
                    <Check className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copiedQrUrl ? 'Copied URL!' : 'Copy URL'}</span>
                </button>
                <button
                  onClick={() => window.open(pairUrl, '_blank')}
                  className="p-2.5 bg-white/5 hover:bg-white/10 border border-white/12 text-[#F5EFE6] rounded-xl transition"
                  title="Open in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* 3. 6-Digit PIN Send/Receive Modal */}
        {isPinOpen && (
          <motion.div
            key="pin-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            data-modal="true"
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 cursor-default"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="bg-[#181310]/95 backdrop-blur-xl border border-[#F5EFE6]/15 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.7)] text-[#F5EFE6] p-6 sm:p-8 max-w-md w-full relative"
            >
              <button
                onClick={() => setIsPinOpen(false)}
                className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[#F5EFE6]/70 hover:text-white flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3.5 mb-5">
                <div className="w-10 h-10 rounded-xl bg-amber-200/10 border border-amber-200/20 text-amber-200 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-xl font-normal tracking-tight text-[#F5EFE6]">
                    6-Digit Code
                  </h3>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#F5EFE6]/50">
                    Ephemeral 1-to-1 cross-network transfer
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 bg-black/40 border border-white/10 p-1 rounded-xl mb-5">
                <button
                  type="button"
                  onClick={() => setPinTab('send')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg font-mono text-[11px] uppercase tracking-wider transition ${
                    pinTab === 'send'
                      ? 'bg-amber-200/15 border border-amber-200/25 text-amber-100'
                      : 'text-[#F5EFE6]/50 hover:text-[#F5EFE6]/80'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Send with Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPinTab('receive')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg font-mono text-[11px] uppercase tracking-wider transition ${
                    pinTab === 'receive'
                      ? 'bg-amber-200/15 border border-amber-200/25 text-amber-100'
                      : 'text-[#F5EFE6]/50 hover:text-[#F5EFE6]/80'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Receive with Code</span>
                </button>
              </div>

              {pinTab === 'send' ? (
                <div className="space-y-4">
                  <input
                    ref={pinFileInputRef}
                    type="file"
                    multiple
                    accept="video/*,image/*,application/*"
                    onChange={handlePinFileSelect}
                    className="hidden"
                  />

                  {!generatedPin ? (
                    <button
                      type="button"
                      onClick={() => pinFileInputRef.current?.click()}
                      className="w-full border border-dashed border-white/20 hover:border-amber-200/50 bg-black/25 rounded-xl p-8 flex flex-col items-center gap-2.5 transition"
                    >
                      <Upload className="w-6 h-6 text-amber-200" />
                      <span className="font-serif text-base text-[#F5EFE6]">
                        Pick file(s) to generate 6-digit PIN
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#F5EFE6]/45">
                        Auto-streams once receiver joins your PIN
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#F5EFE6]/50">
                          Active PIN
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const pin = generateSixDigitPin();
                            setGeneratedPin(pin);
                            setHasStreamedPin(false);
                            joinCodeRoom(`CODE-${pin}`);
                          }}
                          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-amber-200/80 hover:text-amber-200 transition"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>New PIN</span>
                        </button>
                      </div>

                      <div className="relative flex items-center justify-center bg-black/45 border border-amber-200/25 rounded-xl py-4 px-4">
                        <span className="text-amber-200 font-mono text-4xl font-bold tracking-[0.2em]">
                          {generatedPin}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(generatedPin);
                            setCopiedPin(true);
                            setTimeout(() => setCopiedPin(false), 2000);
                          }}
                          className="absolute right-3 p-2 bg-white/5 hover:bg-white/10 border border-white/12 text-[#F5EFE6] rounded-xl transition"
                        >
                          {copiedPin ? (
                            <Check className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center gap-2 font-mono text-xs text-[#F5EFE6]/70">
                        <FileText className="w-4 h-4 text-amber-200 flex-shrink-0" />
                        <span className="truncate">{pinQueuedFiles[0]?.file.name}</span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleJoinReceivePin} className="space-y-4">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={receivePin}
                    onChange={(e) => setReceivePin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full py-4 px-4 text-center font-mono text-4xl font-bold tracking-[0.2em] bg-black/40 border border-white/12 focus:border-amber-200/50 text-[#F5EFE6] placeholder:text-[#F5EFE6]/30 rounded-xl outline-none"
                  />
                  <button
                    type="submit"
                    disabled={receivePin.length !== 6}
                    className="w-full bg-[#F5EFE6] hover:bg-white disabled:opacity-40 text-[#14110F] font-mono text-xs font-semibold uppercase tracking-wider rounded-xl py-2.5 transition"
                  >
                    Join Room &amp; Receive
                  </button>
                </form>
              )}

              {isCustomRoom && (
                <button
                  type="button"
                  onClick={() => {
                    setGeneratedPin('');
                    setPinQueuedFiles([]);
                    setHasStreamedPin(false);
                    leaveCodeRoom();
                    setIsPinOpen(false);
                  }}
                  className="mt-4 w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white/5 hover:bg-white/10 border border-white/12 text-[#F5EFE6] font-mono text-[10px] uppercase tracking-wider rounded-xl transition"
                >
                  <Radio className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Return to #STUDIO-LAN</span>
                </button>
              )}
            </motion.div>
          </motion.div>
        )}

        {/* 4. Secret Vault Modal */}
        {isVaultOpen && (
          <motion.div
            key="vault-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            data-modal="true"
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 cursor-default"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="bg-[#181310]/95 backdrop-blur-xl border border-[#F5EFE6]/15 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.7)] text-[#F5EFE6] p-6 sm:p-8 max-w-xl w-full max-h-[88vh] overflow-y-auto relative"
            >
              <button
                onClick={() => setIsVaultOpen(false)}
                className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[#F5EFE6]/70 hover:text-white flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3.5 mb-5 pb-4 border-b border-white/10">
                <div className="w-10 h-10 rounded-xl bg-amber-200/10 border border-amber-200/20 text-amber-200 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-xl font-normal tracking-tight text-[#F5EFE6]">
                    Secret Vault
                  </h3>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#F5EFE6]/50">
                    Client-side AES-GCM encryption over WebRTC DataChannel
                  </p>
                </div>
              </div>

              <form onSubmit={handleSendSecret} className="space-y-3.5 mb-6">
                <textarea
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  rows={3}
                  placeholder="Paste passwords, API keys, or confidential notes..."
                  className="w-full p-3.5 text-sm bg-black/40 border border-white/12 focus:border-amber-200/50 text-[#F5EFE6] placeholder:text-[#F5EFE6]/30 rounded-xl outline-none font-mono"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <input
                      type="password"
                      value={notePassphrase}
                      onChange={(e) => setNotePassphrase(e.target.value)}
                      placeholder="Passphrase"
                      className="w-full pl-9 pr-3 py-2.5 text-xs bg-black/40 border border-white/12 focus:border-amber-200/50 text-[#F5EFE6] placeholder:text-[#F5EFE6]/30 rounded-xl outline-none font-mono"
                    />
                    <Key className="w-3.5 h-3.5 text-[#F5EFE6]/40 absolute left-3 top-3" />
                  </div>
                  <select
                    value={noteTargetPeerId}
                    onChange={(e) => setNoteTargetPeerId(e.target.value)}
                    className="w-full py-2.5 px-3 text-xs bg-black/40 border border-white/12 focus:border-amber-200/50 text-[#F5EFE6] rounded-xl outline-none font-mono"
                  >
                    <option value="" className="bg-[#161311]">
                      Broadcast to Room
                    </option>
                    {peers.map((p) => (
                      <option key={p.id} value={p.id} className="bg-[#161311]">
                        {p.deviceName}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={!noteText.trim() || !notePassphrase.trim()}
                  className="w-full bg-[#F5EFE6] hover:bg-white disabled:opacity-40 text-[#14110F] font-mono text-xs font-semibold uppercase tracking-wider rounded-xl py-2.5 transition"
                >
                  Encrypt &amp; Send Note
                </button>
              </form>

              <div className="space-y-3">
                <h4 className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#F5EFE6]/50">
                  Received Secrets ({secretNotes.length})
                </h4>
                {secretNotes.length === 0 ? (
                  <p className="text-center py-5 font-mono text-[11px] text-[#F5EFE6]/40 border border-dashed border-white/12 rounded-xl bg-black/20">
                    No encrypted secrets received yet
                  </p>
                ) : (
                  secretNotes.map((note) => (
                    <div
                      key={note.id}
                      className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#F5EFE6]">
                          {note.status === 'decrypted' ? (
                            <Unlock className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-amber-200" />
                          )}
                          {note.senderName}
                        </span>
                        <span className="font-mono text-[10px] text-[#F5EFE6]/45">
                          {new Date(note.timestamp).toLocaleTimeString()}
                        </span>
                      </div>

                      {note.status === 'decrypted' ? (
                        <div className="p-3 bg-emerald-500/10 rounded-xl border border-emerald-400/25 flex items-start justify-between gap-2">
                          <p className="text-xs font-mono text-emerald-200 break-all">
                            {note.decryptedText}
                          </p>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(note.decryptedText || '');
                              setCopiedSecretId(note.id);
                              setTimeout(() => setCopiedSecretId(null), 2000);
                            }}
                            className="p-1.5 bg-white/5 hover:bg-white/10 border border-white/12 text-[#F5EFE6] rounded-lg transition"
                          >
                            {copiedSecretId === note.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex gap-2">
                            <input
                              type="password"
                              placeholder="Passphrase to unlock"
                              value={decryptPassphrases[note.id] || ''}
                              onChange={(e) =>
                                setDecryptPassphrases((prev) => ({
                                  ...prev,
                                  [note.id]: e.target.value,
                                }))
                              }
                              className="flex-1 px-3 py-2 text-xs bg-black/40 border border-white/12 focus:border-amber-200/50 text-[#F5EFE6] placeholder:text-[#F5EFE6]/30 rounded-xl outline-none font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => handleDecryptSecret(note.id)}
                              className="px-4 py-2 bg-[#F5EFE6] hover:bg-white text-[#14110F] font-mono text-[10px] font-semibold uppercase tracking-wider rounded-xl transition"
                            >
                              Decrypt
                            </button>
                          </div>
                          {note.status === 'failed' && (
                            <p className="font-mono text-[11px] text-rose-400 flex items-center gap-1">
                              <ShieldAlert className="w-3 h-3" />
                              Incorrect passphrase.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AirDrop Consent Modal & Received Files Drawer */}
      <TransferModal
        request={pendingConsent}
        onAccept={(id) => respondConsent(id, true)}
        onDecline={(id) => respondConsent(id, false)}
      />
      <ReceivedFilesDrawer files={receivedFiles} onDismiss={dismissReceivedFile} />
    </div>
  );
}

export default App;
