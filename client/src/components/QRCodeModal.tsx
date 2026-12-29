import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { QrCode, Copy, Check, Wifi, X, ExternalLink, Smartphone } from 'lucide-react';

interface QRCodeModalProps {
  myIP?: string;
}

export const QRCodeModal: React.FC<QRCodeModalProps> = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const pairUrl = window.location.origin;

  const handleCopy = () => {
    navigator.clipboard.writeText(pairUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        data-cursor-label="SCAN QR TO PAIR"
        data-cursor-hint="Open a mobile QR code to pair any phone on your network"
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white hover:bg-stone-50 text-[#1C1917] border border-stone-200/80 shadow-2xs transition-all hover:scale-[1.02] active:scale-[0.98]"
        title="Pair Phone via QR Code"
      >
        <QrCode className="w-3.5 h-3.5 text-amber-800" />
        <span>Pair Phone</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs animate-fade-in"
        >
          <div className="bg-[#FAF7F2] rounded-3xl p-6 sm:p-8 max-w-sm w-full shadow-2xl border border-stone-200 relative">
            <button
              onClick={() => setIsOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white hover:bg-stone-100 flex items-center justify-center text-stone-400 hover:text-stone-700 transition-colors border border-stone-200"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3.5 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-white p-2.5 flex items-center justify-center shadow-xs border border-stone-200/80">
                <Smartphone className="w-6 h-6 text-[#1C1917]" />
              </div>
              <div>
                <h3 className="font-serif text-xl font-bold text-[#1C1917] leading-tight">
                  Pair Phone
                </h3>
                <p className="text-xs text-stone-500 font-medium mt-0.5">
                  Scan from your mobile camera
                </p>
              </div>
            </div>

            {/* QR Code Container */}
            <div className="bg-white rounded-3xl p-6 flex flex-col items-center justify-center border border-stone-200/80 shadow-sm mb-5">
              <div className="p-3 bg-white rounded-2xl border border-stone-100 shadow-inner">
                <QRCodeSVG
                  value={pairUrl}
                  size={180}
                  level="M"
                  includeMargin={false}
                  bgColor="#FFFFFF"
                  fgColor="#1C1917"
                />
              </div>

              <div className="mt-4 flex items-center gap-1.5 text-xs text-stone-600 font-mono text-center">
                <Wifi className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                <span className="truncate max-w-[220px]">{pairUrl}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleCopy}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-[#1C1917] hover:bg-stone-800 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>Copied URL!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy URL</span>
                  </>
                )}
              </button>

              <button
                onClick={() => window.open(pairUrl, '_blank')}
                title="Open in new tab"
                className="p-2.5 rounded-2xl bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 transition-colors shadow-2xs"
              >
                <ExternalLink className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
