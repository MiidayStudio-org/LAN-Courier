import React, { useState, useRef } from 'react';
import { useWebRTC } from './hooks/useWebRTC';
import { TransferModal } from './components/TransferModal';
import { TransferHUD } from './components/TransferHUD';
import { TransferLedger } from './components/TransferLedger';
import { ReceivedFilesDrawer } from './components/ReceivedFilesDrawer';
import { RoomCodeSwitcher } from './components/RoomCodeSwitcher';
import { SecretBeamModal } from './components/SecretBeamModal';
import { QRCodeModal } from './components/QRCodeModal';
import { getPeerTheme, formatBytes } from './utils/names';
import { FileItem, parseDroppedItems } from './utils/fileTree';
import { 
  WifiOff, 
  ShieldCheck, 
  Edit2, 
  Check, 
  Radio,
  Share2,
  FolderTree,
  Upload,
  Film,
  Sparkles,
  PlusCircle,
  Trash2,
  Send,
  Laptop,
  Smartphone,
  Tablet,
  FileText,
  Lock,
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
    transferLedger,
    clearTransferLedger,
    dismissReceivedFile,
    sendFiles,
    respondConsent,
    sendSecretNote,
    decryptSecretNote,
    joinCustomRoom,
    resetToSubnetRoom,
    simulatePeer,
    updateDeviceName,
  } = useWebRTC();

  const [isEditingName, setIsEditingName] = useState(false);
  const [customName, setCustomName] = useState(self.name);
  const [stagedFiles, setStagedFiles] = useState<FileItem[]>([]);
  const [isCanvasDragOver, setIsCanvasDragOver] = useState(false);
  const [activeHoverPeerId, setActiveHoverPeerId] = useState<string | null>(null);

  const stagingInputRef = useRef<HTMLInputElement>(null);
  const peerFileInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (customName.trim()) {
      updateDeviceName(customName.trim());
      setIsEditingName(false);
    }
  };

  const handleStagingFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const items: FileItem[] = Array.from(e.target.files).map((f) => ({
        file: f,
        relativePath: f.name,
      }));
      setStagedFiles((prev) => [...prev, ...items]);
    }
  };

  const handleGlobalDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsCanvasDragOver(false);
    setActiveHoverPeerId(null);
    const items = await parseDroppedItems(e.dataTransfer);
    if (items.length > 0) {
      // If dropped onto a specific peer, send directly
      if (activeHoverPeerId) {
        sendFiles(activeHoverPeerId, items);
      } else if (peers.length === 1) {
        // If there's only one peer in the room, send directly
        sendFiles(peers[0].id, items);
      } else {
        // Otherwise stage the files
        setStagedFiles((prev) => [...prev, ...items]);
      }
    }
  };

  const handlePeerFileSelect = (peerId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const items: FileItem[] = Array.from(e.target.files).map((f) => ({
        file: f,
        relativePath: f.name,
      }));
      sendFiles(peerId, items);
      // Reset input value so same files can be chosen again
      e.target.value = '';
    }
  };

  const triggerPeerPicker = (peerId: string) => {
    const input = peerFileInputRefs.current.get(peerId);
    if (input) {
      input.click();
    }
  };

  const removeStagedItem = (index: number) => {
    setStagedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const beamStagedToPeer = (targetPeerId: string) => {
    if (stagedFiles.length === 0) return;
    sendFiles(targetPeerId, stagedFiles);
    setStagedFiles([]);
  };

  const totalStagedSize = stagedFiles.reduce((sum, item) => sum + item.file.size, 0);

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

  return (
    <div 
      onDragOver={(e) => { e.preventDefault(); setIsCanvasDragOver(true); }}
      onDragLeave={() => setIsCanvasDragOver(false)}
      onDrop={handleGlobalDrop}
      className="min-h-screen bg-[#FAF7F2] text-[#1C1917] flex flex-col justify-between p-4 sm:p-8 max-w-7xl mx-auto selection:bg-amber-500/20 selection:text-[#1C1917] font-sans relative"
    >
      {/* 1. Header Bar */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-stone-200/80">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white p-2 flex items-center justify-center border border-stone-200/90 shadow-xs flex-shrink-0 group hover:scale-105 transition-all">
            <img src="/logo.svg" alt="CourierStudio Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
                CourierStudio
              </h1>
              <span className="text-[10px] uppercase font-bold tracking-widest px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                AirDrop Radar Mesh
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-0.5 font-medium">
              Zero-cloud local area beam engine & encrypted secret vault
            </p>
          </div>
        </div>

        {/* Action Controls & Navigation */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Dynamic Connection Status Indicator */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-stone-200/90 text-xs font-semibold text-stone-700 shadow-2xs">
            {isConnected ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-xs animate-pulse" />
                <span className="text-stone-800 font-medium">Mesh Online</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <WifiOff className="w-3.5 h-3.5 text-stone-400" />
                <span className="text-stone-500">Connecting...</span>
              </>
            )}
          </div>

          {/* Quick Pair Phone Button */}
          <QRCodeModal myIP={myIP} />

          {/* 6-Digit PIN Room Switcher */}
          <RoomCodeSwitcher
            roomCode={roomCode}
            isCustomRoom={isCustomRoom}
            onJoinCustomRoom={joinCustomRoom}
            onResetToSubnet={resetToSubnetRoom}
          />

          {/* Encrypted Secret Vault */}
          <SecretBeamModal
            peers={peers}
            secretNotes={secretNotes}
            onSendSecret={sendSecretNote}
            onDecryptSecret={decryptSecretNote}
          />

          {/* Simulate Peer Shortcut */}
          <button
            onClick={simulatePeer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-stone-100 hover:bg-stone-200/80 text-stone-700 border border-stone-200/90 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-2xs"
            title="Create a simulated peer to test media beaming locally"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-700" />
            <span className="hidden sm:inline">Simulate Peer</span>
          </button>
        </div>
      </header>

      {/* 2. Main Canvas */}
      <main className="flex-1 py-6 sm:py-8 space-y-6">
        
        {/* Active Transfer Progress HUD */}
        {activeTransfers.length > 0 && (
          <section className="animate-fade-in">
            <TransferHUD transfers={activeTransfers} />
          </section>
        )}

        {/* Central Concentric Radar Canvas */}
        <section className="relative rounded-3xl bg-white border border-stone-200/90 shadow-sm p-6 sm:p-12 overflow-hidden min-h-[460px] sm:min-h-[540px] flex flex-col items-center justify-center text-center">
          
          {/* Concentric Radar Rings */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            {/* Outer ring */}
            <div className="w-[500px] h-[500px] sm:w-[620px] sm:h-[620px] rounded-full border border-stone-200/50 radar-ring pointer-events-none" />
            {/* Middle ring */}
            <div className="w-[360px] h-[360px] sm:w-[440px] sm:h-[440px] rounded-full border border-stone-200/70 radar-ring-delayed pointer-events-none" />
            {/* Inner ring */}
            <div className="w-[220px] h-[220px] sm:w-[260px] sm:h-[260px] rounded-full border border-stone-200 pointer-events-none" />
          </div>

          {/* Center Host Device (YOU) */}
          <div className="relative z-10 flex flex-col items-center">
            <div className="relative group">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-stone-900 text-white flex items-center justify-center font-serif text-2xl sm:text-3xl font-bold shadow-lg border-2 border-white ring-4 ring-stone-100 group-hover:scale-105 transition-transform duration-300">
                {self.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
              </div>
              <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-stone-800 text-white text-[10px] font-bold uppercase tracking-wider shadow-xs border border-white">
                YOU
              </span>
            </div>

            {/* Host Device Name & Inline Rename */}
            <div className="mt-4">
              {isEditingName ? (
                <form onSubmit={handleSaveName} className="flex items-center gap-2 justify-center">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    autoFocus
                    className="px-2.5 py-0.5 rounded-lg text-sm font-bold text-stone-900 border border-stone-300 focus:outline-none bg-white text-center shadow-inner"
                  />
                  <button type="submit" className="p-1 rounded-lg bg-stone-900 text-white hover:bg-stone-800">
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center justify-center gap-1.5">
                  <h2 className="text-base sm:text-lg font-bold text-stone-900">
                    {self.name}
                  </h2>
                  <button
                    onClick={() => {
                      setCustomName(self.name);
                      setIsEditingName(true);
                    }}
                    className="text-stone-400 hover:text-stone-700 p-0.5 transition-colors"
                    title="Rename Device"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-center gap-2 mt-1">
                <span className="text-[11px] font-mono text-stone-500">
                  {myIP || 'Local Mesh'}
                </span>
                <span className="text-stone-300">•</span>
                <span className="text-[11px] font-mono text-amber-800 bg-amber-500/10 px-2 py-0.5 rounded-md font-semibold border border-amber-600/20">
                  {roomCode || '#STUDIO-LAN'}
                </span>
              </div>
            </div>
          </div>

          {/* Orbiting Discovered Peers */}
          {peers.length > 0 ? (
            <div className="w-full max-w-4xl mt-8 sm:mt-12 relative z-10">
              <div className="flex items-center justify-between mb-4 px-2">
                <div className="flex items-center gap-2 text-left">
                  <Radio className="w-4 h-4 text-emerald-600 animate-pulse" />
                  <span className="text-xs font-bold uppercase tracking-widest text-stone-600">
                    Discovered Peers ({peers.length})
                  </span>
                </div>
                <span className="text-xs text-stone-500 flex items-center gap-1">
                  <FolderTree className="w-3.5 h-3.5 text-stone-400" />
                  <span>Drop or tap peer avatar to beam</span>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
                      onClick={() => triggerPeerPicker(peer.id)}
                      className={`relative group rounded-3xl p-5 text-left transition-all duration-300 bg-white border cursor-pointer ${
                        activeHoverPeerId === peer.id
                          ? 'border-amber-500 shadow-lg scale-[1.03] ring-2 ring-amber-500/20 bg-amber-50/20'
                          : 'border-stone-200/90 shadow-xs hover:border-stone-400 hover:shadow-md hover:scale-[1.01]'
                      }`}
                    >
                      {/* Hidden File Input for Native File Picker */}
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

                      <div className="flex items-start justify-between gap-3">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-serif text-lg font-bold border ${theme.bg} shadow-2xs group-hover:scale-105 transition-transform`}>
                          {peer.deviceName.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                        </div>

                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                          {getDeviceIcon(peer.deviceType)}
                          <span className="capitalize">{peer.deviceType || 'Desktop'}</span>
                        </div>
                      </div>

                      <div className="mt-3.5">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-stone-900 text-base truncate" title={peer.deviceName}>
                            {peer.deviceName}
                          </h3>
                          <span className={`w-2 h-2 rounded-full ${theme.dot} animate-pulse flex-shrink-0`} />
                        </div>

                        <p className="text-xs text-stone-500 font-mono mt-0.5">
                          {peer.ipAddress || peer.ip || 'LAN Peer'}
                        </p>
                      </div>

                      {/* Action Prompt */}
                      <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-semibold text-stone-700">
                        <span className="inline-flex items-center gap-1.5 text-stone-900 group-hover:text-amber-800">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Tap or Drop to Beam</span>
                        </span>
                        <Send className="w-3.5 h-3.5 text-stone-400 group-hover:translate-x-1 transition-transform" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mt-8 relative z-10 max-w-md">
              <p className="text-sm font-semibold text-stone-800">
                Scanning for nearby devices on this Wi-Fi network...
              </p>
              <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                Open CourierStudio on your phone by clicking <strong>Pair Phone</strong> above, or click <strong>Simulate Peer</strong> to test beaming 4K video locally.
              </p>

              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  onClick={simulatePeer}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold shadow-xs transition-transform hover:scale-105"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Simulate Peer Node</span>
                </button>

                <button
                  onClick={() => window.open(window.location.href, '_blank')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-stone-100 text-stone-700 text-xs font-semibold border border-stone-200 shadow-2xs transition-transform hover:scale-105"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Open 2nd Tab</span>
                </button>
              </div>
            </div>
          )}

          {/* Drag Overlay */}
          {isCanvasDragOver && (
            <div className="absolute inset-0 bg-stone-900/10 backdrop-blur-xs rounded-3xl border-2 border-dashed border-stone-400 flex flex-col items-center justify-center z-30 pointer-events-none animate-fade-in">
              <div className="p-4 rounded-2xl bg-white shadow-xl flex items-center gap-3 border border-stone-200">
                <Upload className="w-6 h-6 text-stone-900 animate-bounce" />
                <p className="text-sm font-bold text-stone-900">
                  Release files to beam to peer or stage
                </p>
              </div>
            </div>
          )}
        </section>

        {/* 3. Staging Bay (Collapsible / Dynamic) */}
        {stagedFiles.length > 0 && (
          <section className="bg-white rounded-3xl p-6 border border-stone-200/90 shadow-xs animate-fade-in">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800 shadow-2xs">
                  <Film className="w-5 h-5 text-amber-800" />
                </div>
                <div>
                  <h3 className="font-serif text-lg font-bold text-stone-900 leading-tight">
                    Staged Media Bay
                  </h3>
                  <p className="text-xs text-stone-500 font-medium">Ready to beam to discovered peers</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="file"
                  multiple
                  accept="video/*,image/*,application/*"
                  ref={stagingInputRef}
                  onChange={handleStagingFiles}
                  className="hidden"
                />
                <button
                  onClick={() => stagingInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold border border-stone-200 transition-colors"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-stone-500" />
                  <span>Add More</span>
                </button>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-stone-100 text-stone-800 border border-stone-200">
                  {stagedFiles.length} file{stagedFiles.length > 1 ? 's' : ''} ({formatBytes(totalStagedSize)})
                </span>
                <button
                  onClick={() => setStagedFiles([])}
                  className="p-1.5 rounded-full text-stone-400 hover:text-rose-600 transition-colors"
                  title="Clear staged files"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Staged Items List */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
              {stagedFiles.map((item, idx) => (
                <div 
                  key={idx}
                  className="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-stone-50 border border-stone-200/80 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-stone-500 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate" title={item.file.name}>
                        {item.file.name}
                      </p>
                      <p className="text-[10px] text-stone-500 font-mono">
                        {formatBytes(item.file.size)}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => removeStagedItem(idx)}
                    className="p-1 rounded-lg text-stone-400 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Beam Action Buttons */}
            {peers.length > 0 ? (
              <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-stone-500 mr-2">Beam batch to:</span>
                {peers.map((peer) => (
                  <button
                    key={peer.id}
                    onClick={() => beamStagedToPeer(peer.id)}
                    className="inline-flex items-center gap-2 py-2 px-4 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-all shadow-xs"
                  >
                    <Send className="w-3.5 h-3.5 text-amber-300" />
                    <span>{peer.deviceName}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-stone-500 pt-2 border-t border-stone-100">
                Connect a peer or click <strong>Simulate Peer</strong> to beam these staged files.
              </p>
            )}
          </section>
        )}

        {/* 4. Session Transfer Ledger */}
        <section>
          <TransferLedger
            ledger={transferLedger}
            onClearLedger={clearTransferLedger}
          />
        </section>
      </main>

      {/* AirDrop-Style Consent Modal */}
      <TransferModal
        request={pendingConsent}
        onAccept={(id) => respondConsent(id, true)}
        onDecline={(id) => respondConsent(id, false)}
      />

      {/* Received Files Download Drawer */}
      <ReceivedFilesDrawer
        files={receivedFiles}
        onDismiss={dismissReceivedFile}
      />

      {/* 5. Minimal Editorial Footer */}
      <footer className="mt-8 pt-4 border-t border-stone-200/80">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500">
          <div className="flex items-center gap-2">
            <span className="font-serif font-bold text-stone-800">CourierStudio</span>
            <span>•</span>
            <span>High-Speed Local Area Beam</span>
          </div>

          <div className="flex items-center gap-4 font-medium">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Direct WebRTC</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-700" />
              <span>AES-256 Vault</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span>Zero Cloud</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
