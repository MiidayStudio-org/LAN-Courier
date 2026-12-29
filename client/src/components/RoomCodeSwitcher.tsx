import React, { useState, useEffect, useRef } from 'react';
import { KeyRound, RefreshCw, Radio, Upload, Download, X, FileText, Check, Copy } from 'lucide-react';
import { Peer } from '../types';
import { FileItem } from '../utils/fileTree';
import { formatBytes } from '../utils/names';

interface RoomCodeSwitcherProps {
  roomCode: string;
  isCustomRoom: boolean;
  peers: Peer[];
  onJoinCodeRoom: (code: string) => void;
  onLeaveCodeRoom: () => void;
  onAutoStreamFiles: (targetPeerId: string, items: FileItem[]) => Promise<void>;
}

export function RoomCodeSwitcher({
  roomCode,
  isCustomRoom,
  peers,
  onJoinCodeRoom,
  onLeaveCodeRoom,
  onAutoStreamFiles,
}: RoomCodeSwitcherProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'send' | 'receive'>('send');
  const [receivePin, setReceivePin] = useState('');
  const [generatedPin, setGeneratedPin] = useState('');
  const [queuedFiles, setQueuedFiles] = useState<FileItem[]>([]);
  const [hasStreamedPin, setHasStreamedPin] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const generateSixDigitPin = () => {
    return String(Math.floor(100000 + Math.random() * 900000));
  };

  // Auto-stream queued files as soon as a receiver joins the CODE-XXXXXX room
  useEffect(() => {
    if (
      activeTab === 'send' &&
      generatedPin &&
      queuedFiles.length > 0 &&
      !hasStreamedPin &&
      roomCode === `CODE-${generatedPin}` &&
      peers.length > 0
    ) {
      const receiver = peers.find((p) => !p.id.startsWith('sim-')) || peers[0];
      if (receiver) {
        setHasStreamedPin(true);
        onAutoStreamFiles(receiver.id, queuedFiles).then(() => {
          setIsOpen(false);
        });
      }
    }
  }, [activeTab, generatedPin, queuedFiles, hasStreamedPin, roomCode, peers, onAutoStreamFiles]);

  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const items: FileItem[] = Array.from(e.target.files).map((f) => ({
        file: f,
        relativePath: f.name,
      }));
      setQueuedFiles(items);
      const pin = generateSixDigitPin();
      setGeneratedPin(pin);
      setHasStreamedPin(false);
      onJoinCodeRoom(`CODE-${pin}`);
      e.target.value = '';
    }
  };

  const handleRegeneratePin = () => {
    const pin = generateSixDigitPin();
    setGeneratedPin(pin);
    setHasStreamedPin(false);
    onJoinCodeRoom(`CODE-${pin}`);
  };

  const handleJoinReceivePin = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = receivePin.replace(/\D/g, '').slice(0, 6);
    if (digits.length === 6) {
      onJoinCodeRoom(`CODE-${digits}`);
      setIsOpen(false);
    }
  };

  const handleCopyPin = () => {
    if (!generatedPin) return;
    navigator.clipboard.writeText(generatedPin);
    setCopiedPin(true);
    setTimeout(() => setCopiedPin(false), 2000);
  };

  const handleClose = () => {
    setIsOpen(false);
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        data-cursor-label="SEND VIA 6-DIGIT PIN"
        data-cursor-hint="Generate or enter a 6-digit PIN for direct 1-to-1 remote transfer"
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white hover:bg-stone-50 border border-stone-200/80 text-[#1C1917] transition-all hover:scale-[1.02] active:scale-[0.98] shadow-2xs"
        title="6-Digit Code (Send Anywhere)"
      >
        <KeyRound className={`w-3.5 h-3.5 ${isCustomRoom ? 'text-amber-600' : 'text-amber-800'}`} />
        <span>{isCustomRoom ? roomCode : '6-Digit Code'}</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs animate-fade-in"
        >
          <div className="bg-[#FAF7F2] rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-stone-200 relative">
            <button
              onClick={handleClose}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white hover:bg-stone-100 flex items-center justify-center text-stone-400 hover:text-stone-700 transition-colors border border-stone-200"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3.5 mb-5">
              <div className="w-11 h-11 rounded-2xl bg-white border border-stone-200/80 flex items-center justify-center text-[#1C1917] shadow-xs">
                <KeyRound className="w-5 h-5 text-amber-800" />
              </div>
              <div>
                <h3 className="font-serif text-xl font-bold text-[#1C1917] leading-tight">
                  6-Digit Code Transfer
                </h3>
                <p className="text-xs text-stone-500 font-medium mt-0.5">
                  Ephemeral 1-to-1 P2P beam across any network
                </p>
              </div>
            </div>

            {/* Mode Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-200/60 rounded-2xl mb-5">
              <button
                type="button"
                onClick={() => setActiveTab('send')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'send'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-stone-600 hover:text-[#1C1917]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Send with Code</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('receive')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'receive'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-stone-600 hover:text-[#1C1917]'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Receive with Code</span>
              </button>
            </div>

            {activeTab === 'send' ? (
              <div className="space-y-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="video/*,image/*,application/*"
                  onChange={handleSelectFiles}
                  className="hidden"
                />

                {!generatedPin ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-10 px-6 rounded-3xl bg-white hover:bg-stone-50 border-2 border-dashed border-stone-300 hover:border-amber-600/60 flex flex-col items-center justify-center gap-2.5 transition-all"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-bold text-[#1C1917]">
                      Pick file(s) to generate 6-digit PIN
                    </p>
                    <p className="text-xs text-stone-500">
                      Auto-streams as soon as the receiver enters your code
                    </p>
                  </button>
                ) : (
                  <div className="bg-white rounded-3xl p-5 border border-stone-200/80 shadow-xs space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold uppercase tracking-widest text-stone-500">
                        Active Room PIN
                      </span>
                      <button
                        type="button"
                        onClick={handleRegeneratePin}
                        className="inline-flex items-center gap-1 text-stone-600 hover:text-[#1C1917] font-semibold"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>New PIN</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 bg-[#FAF7F2] px-4 py-3 rounded-2xl border border-stone-200">
                      <span className="font-mono text-3xl font-bold tracking-[0.25em] text-[#1C1917]">
                        {generatedPin}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyPin}
                        className="p-2 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-stone-700 transition-colors"
                        title="Copy 6-digit PIN"
                      >
                        {copiedPin ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-stone-50 border border-stone-200/80 text-xs">
                      <FileText className="w-4 h-4 text-amber-800 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[#1C1917] truncate">
                          {queuedFiles[0]?.file.name}
                          {queuedFiles.length > 1 ? ` (+${queuedFiles.length - 1} more)` : ''}
                        </p>
                        <p className="text-[11px] font-mono text-stone-500">
                          {formatBytes(queuedFiles.reduce((s, f) => s + f.file.size, 0))}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-[11px] font-bold text-amber-800 hover:underline"
                      >
                        Change
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-stone-600">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>
                        Joined <code className="font-mono font-bold text-[#1C1917]">CODE-{generatedPin}</code> — waiting for receiver...
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleJoinReceivePin} className="space-y-4 bg-white p-5 rounded-3xl border border-stone-200/80 shadow-xs">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-widest text-stone-500 mb-2">
                    Enter Sender&apos;s 6-Digit PIN
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={receivePin}
                    onChange={(e) => setReceivePin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-4 py-3 rounded-2xl text-center font-mono font-bold text-2xl tracking-[0.3em] bg-[#FAF7F2] border border-stone-200 text-[#1C1917] focus:outline-none focus:border-stone-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={receivePin.length !== 6}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#1C1917] hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-bold transition-all shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Join Room &amp; Receive</span>
                </button>
              </form>
            )}

            {isCustomRoom && (
              <div className="mt-4 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => {
                    setGeneratedPin('');
                    setQueuedFiles([]);
                    setHasStreamedPin(false);
                    onLeaveCodeRoom();
                    setIsOpen(false);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 text-xs font-semibold transition-colors"
                >
                  <Radio className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Return to #STUDIO-LAN</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
