import React from 'react';
import { LedgerEntry } from '../types';
import { formatBytes } from '../utils/names';
import { History, ArrowUpRight, ArrowDownLeft, Trash2, CheckCircle2, XCircle } from 'lucide-react';

interface TransferLedgerProps {
  ledger: LedgerEntry[];
  onClearLedger: () => void;
}

export const TransferLedger: React.FC<TransferLedgerProps> = ({ ledger, onClearLedger }) => {
  if (ledger.length === 0) return null;

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-7 border border-stone-200/80 shadow-xs space-y-4">
      <div className="flex items-center justify-between pb-3.5 border-b border-stone-100">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-700">
            <History className="w-4 h-4 text-stone-700" />
          </div>
          <div>
            <h3 className="font-serif text-lg font-bold text-stone-900 leading-tight">
              Transfer Ledger
            </h3>
            <p className="text-xs text-stone-500 font-medium">Session audit history</p>
          </div>
        </div>

        <button
          onClick={onClearLedger}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-stone-500 hover:text-rose-600 hover:bg-rose-50 transition-colors border border-transparent hover:border-rose-200"
          title="Clear Session History"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Clear Ledger</span>
        </button>
      </div>

      <div className="divide-y divide-stone-100 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-stone-400 uppercase tracking-widest font-bold text-[10px]">
              <th className="pb-2.5 font-bold">Direction</th>
              <th className="pb-2.5 font-bold">File Details</th>
              <th className="pb-2.5 font-bold hidden sm:table-cell">Peer</th>
              <th className="pb-2.5 font-bold hidden md:table-cell">Size</th>
              <th className="pb-2.5 font-bold text-right">Time & Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {ledger.map((entry) => {
              const isSent = entry.direction === 'sending';
              return (
                <tr key={entry.id} className="hover:bg-stone-50/60 transition-colors">
                  <td className="py-3.5 pr-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-7 h-7 rounded-xl flex items-center justify-center ${
                          isSent ? 'bg-stone-100 text-stone-800 border border-stone-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {isSent ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownLeft className="w-3.5 h-3.5" />}
                      </span>
                      <span className="font-semibold text-stone-700 capitalize hidden sm:inline">
                        {isSent ? 'Sent' : 'Received'}
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 pr-3 max-w-[180px] sm:max-w-xs">
                    <p className="font-bold text-stone-900 truncate" title={entry.fileName}>
                      {entry.fileName}
                    </p>
                    <p className="text-[11px] text-stone-500 sm:hidden">
                      {formatBytes(entry.fileSize)} • {entry.peerName}
                    </p>
                  </td>

                  <td className="py-3.5 pr-3 hidden sm:table-cell font-medium text-stone-700">
                    {entry.peerName}
                  </td>

                  <td className="py-3.5 pr-3 hidden md:table-cell font-mono text-stone-500">
                    {formatBytes(entry.fileSize)}
                  </td>

                  <td className="py-3.5 text-right">
                    <div className="flex flex-col items-end gap-0.5">
                      <span className="font-mono text-[11px] text-stone-400">
                        {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${
                          entry.status === 'completed'
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                        }`}
                      >
                        {entry.status === 'completed' ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Done</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3 text-rose-600" />
                            <span className="capitalize">{entry.status}</span>
                          </>
                        )}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
