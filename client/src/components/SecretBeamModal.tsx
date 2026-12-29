import React, { useState } from 'react';
import { SecretNote, Peer } from '../types';
import { Lock, Unlock, Key, Copy, Check, ShieldAlert, Sparkles, X } from 'lucide-react';

interface SecretBeamModalProps {
  peers: Peer[];
  secretNotes: SecretNote[];
  onSendSecret: (text: string, passphrase: string, targetPeerId?: string) => void;
  onDecryptSecret: (noteId: string, passphrase: string) => Promise<boolean>;
}

export function SecretBeamModal({
  peers,
  secretNotes,
  onSendSecret,
  onDecryptSecret,
}: SecretBeamModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [targetPeerId, setTargetPeerId] = useState<string>('');
  
  const [decryptPassphrases, setDecryptPassphrases] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim() || !passphrase.trim()) return;
    onSendSecret(noteText, passphrase, targetPeerId || undefined);
    setNoteText('');
    setPassphrase('');
  };

  const handleDecrypt = async (noteId: string) => {
    const pw = decryptPassphrases[noteId];
    if (!pw) return;
    await onDecryptSecret(noteId, pw);
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const lockedCount = secretNotes.filter((n) => n.status === 'locked').length;

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        data-cursor-label="ENCRYPT & SEND NOTE"
        data-cursor-hint="Encrypt sensitive passwords or notes client-side with AES-GCM"
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white hover:bg-stone-50 text-stone-800 border border-stone-200/90 shadow-2xs transition-all hover:scale-[1.02] active:scale-[0.98]"
      >
        <Lock className="w-3.5 h-3.5 text-stone-700" />
        <span>Secret Vault</span>
        {lockedCount > 0 && (
          <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-xs animate-pulse" />
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs animate-fade-in"
        >
          <div className="bg-[#FAF7F2] rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto relative">
            <button
              onClick={() => setIsOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white hover:bg-stone-100 flex items-center justify-center text-stone-400 hover:text-stone-700 transition-colors border border-stone-200"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3.5 mb-6 pb-4 border-b border-stone-200">
              <div className="w-11 h-11 rounded-2xl bg-white border border-stone-200 flex items-center justify-center text-stone-800 shadow-xs">
                <Lock className="w-5 h-5 text-stone-800" />
              </div>
              <div>
                <h3 className="font-serif text-xl font-bold text-stone-900 leading-tight">
                  Encrypted Secret Vault
                </h3>
                <p className="text-xs text-stone-500 font-medium">
                  Client-side AES-256-GCM cipher. Decrypted exclusively in-browser.
                </p>
              </div>
            </div>

            {/* Compose Encrypted Note */}
            <form onSubmit={handleSend} className="space-y-4 mb-8 bg-white p-5 rounded-3xl border border-stone-200/90 shadow-xs">
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  Private Note / Password Payload
                </label>
                <textarea
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  rows={3}
                  placeholder="Paste passwords, recovery phrases, API keys, or confidential notes..."
                  className="w-full p-3 rounded-2xl text-sm bg-stone-50 border border-stone-200 text-stone-900 focus:outline-none focus:border-stone-400 font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Passphrase
                  </label>
                  <div className="relative">
                    <input
                      type="password"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      placeholder="Passphrase to lock"
                      className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-stone-50 border border-stone-200 text-stone-900 focus:outline-none focus:border-stone-400"
                    />
                    <Key className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Recipient Device
                  </label>
                  <select
                    value={targetPeerId}
                    onChange={(e) => setTargetPeerId(e.target.value)}
                    className="w-full py-2 px-3 rounded-xl text-sm bg-stone-50 border border-stone-200 text-stone-900 focus:outline-none focus:border-stone-400"
                  >
                    <option value="">Broadcast to Room (Encrypted)</option>
                    {peers.map((p) => (
                      <option key={p.id} value={p.id} className="text-stone-900">
                        {p.deviceName} ({p.ipAddress || p.ip || 'LAN'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={!noteText.trim() || !passphrase.trim()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-stone-900 hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-bold transition-all shadow-xs"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Encrypt & Beam to Recipient</span>
              </button>
            </form>

            {/* Received Encrypted Vault Notes */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-stone-500 uppercase tracking-widest">
                Received Secret Notes ({secretNotes.length})
              </h4>

              {secretNotes.length === 0 ? (
                <div className="text-center py-6 text-xs text-stone-400 border border-dashed border-stone-200 rounded-3xl bg-white/40">
                  No encrypted secrets received yet
                </div>
              ) : (
                secretNotes.map((note) => (
                  <div
                    key={note.id}
                    className="p-4 rounded-3xl border border-stone-200 bg-white shadow-2xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {note.status === 'decrypted' ? (
                          <Unlock className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Lock className="w-4 h-4 text-amber-600" />
                        )}
                        <span className="text-xs font-bold text-stone-900">
                          From: {note.senderName}
                        </span>
                      </div>
                      <span className="text-[10px] text-stone-400 font-mono">
                        {new Date(note.timestamp).toLocaleTimeString()}
                      </span>
                    </div>

                    {note.status === 'decrypted' ? (
                      <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200 flex items-start justify-between gap-2">
                        <p className="text-sm font-mono text-emerald-900 break-all select-all">
                          {note.decryptedText}
                        </p>
                        <button
                          onClick={() => handleCopy(note.id, note.decryptedText || '')}
                          className="flex-shrink-0 p-1.5 rounded-lg bg-white hover:bg-stone-50 text-stone-700 text-xs border border-stone-200 transition-colors shadow-2xs"
                          title="Copy to clipboard"
                        >
                          {copiedId === note.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="password"
                            placeholder="Enter passphrase to unlock"
                            value={decryptPassphrases[note.id] || ''}
                            onChange={(e) =>
                              setDecryptPassphrases((prev) => ({
                                ...prev,
                                [note.id]: e.target.value,
                              }))
                            }
                            className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-stone-50 border border-stone-200 text-stone-900 focus:outline-none focus:border-stone-400"
                          />
                          <button
                            type="button"
                            onClick={() => handleDecrypt(note.id)}
                            className="px-4 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors shadow-2xs"
                          >
                            Decrypt
                          </button>
                        </div>
                        {note.status === 'failed' && (
                          <p className="text-[11px] text-rose-600 flex items-center gap-1 font-medium">
                            <ShieldAlert className="w-3 h-3" />
                            <span>Incorrect passphrase. Decryption failed.</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
