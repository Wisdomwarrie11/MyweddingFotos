import React, { useRef, useState } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Download, Printer } from 'lucide-react';

interface QrInvitationSectionProps {
  coupleNames: string;
  weddingDate: string;
  venue: string;
  tableImageSrc: string;
}

export function QrInvitationSection({
  coupleNames,
  weddingDate,
  venue,
  tableImageSrc,
}: QrInvitationSectionProps) {
  const shareUrl =
    typeof window !== 'undefined' ? window.location.origin : '';
  const [copied, setCopied] = useState(false);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasWrapRef.current?.querySelector('canvas');
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'wedding-photo-qr-code.png';
    link.click();
  };

  const subtitle = [weddingDate, venue].filter(Boolean).join(' · ');

  return (
    <section
      id="qr-studio"
      className="max-w-6xl mx-auto px-6 py-16 border-t border-zinc-200"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div>
            <h2 className="font-display text-3xl text-zinc-900 tracking-tight text-balance mb-3">
              Share the QR code at the wedding
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed max-w-md">
              Print this card for reception tables or share the link. Anyone who scans the code opens this site to take or upload their photos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="px-4 py-2.5 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download QR
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-lg border border-zinc-200 bg-white text-zinc-800 text-xs font-medium hover:bg-zinc-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Card
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="px-4 py-2.5 rounded-lg border border-zinc-200 bg-white text-zinc-800 text-xs font-medium hover:bg-zinc-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Link Copied' : 'Copy Link'}
            </button>
          </div>

          <div className="rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100 aspect-16/9">
            <img
              src={tableImageSrc}
              alt="Wedding reception table setting"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="lg:col-span-6 flex items-center justify-center">
          <div
            id="printable-qr-card"
            className="w-full max-w-sm bg-white border border-zinc-200 rounded-2xl p-8 text-center shadow-sm"
          >
            <h3 className="font-display text-2xl text-zinc-900 mb-1">
              {coupleNames}
            </h3>
            {subtitle && (
              <p className="text-xs text-zinc-500 mb-6">{subtitle}</p>
            )}

            <div className={`inline-flex p-4 rounded-xl bg-white border border-zinc-200 mb-5 ${!subtitle ? 'mt-4' : ''}`}>
              <QRCodeSVG
                value={shareUrl || 'https://wedding.app'}
                size={200}
                level="M"
                bgColor="#ffffff"
                fgColor="#18181b"
              />
            </div>

            <div ref={canvasWrapRef} className="hidden" aria-hidden="true">
              <QRCodeCanvas
                value={shareUrl || 'https://wedding.app'}
                size={600}
                level="H"
                includeMargin
                bgColor="#ffffff"
                fgColor="#18181b"
              />
            </div>

            <p className="font-display text-lg text-zinc-900 mb-1">
              Scan to Share Your Photos
            </p>
            <p className="text-xs text-zinc-600">
              Open your phone camera and point it at the code
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
