"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import { Flashlight, FlashlightOff, Keyboard, X } from "lucide-react";

interface BarcodeScannerProps {
  /** Chamado com o código lido (EAN-13, Code 128, QR Code...). */
  onDetected: (code: string) => void;
  onClose: () => void;
  title?: string;
  /** Modo contínuo (PDV): continua lendo após cada código. */
  continuous?: boolean;
}

const MESMO_CODIGO_INTERVALO_MS = 2000;

function feedback() {
  try {
    navigator.vibrate?.(80);
    const Ctx =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = 1800;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
    osc.onended = () => void ctx.close();
  } catch {
    /* sem som/vibração: tudo bem */
  }
}

async function pararComSeguranca(scanner: Html5Qrcode) {
  try {
    // 2 = SCANNING, 3 = PAUSED
    const state = scanner.getState();
    if (state === 2 || state === 3) await scanner.stop();
    scanner.clear();
  } catch {
    /* já parado */
  }
}

export function BarcodeScanner({ onDetected, onClose, title = "Bipar código", continuous = false }: BarcodeScannerProps) {
  const elementId = `leitor-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onDetectedRef = useRef(onDetected);
  const ultimoRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const finalizadoRef = useRef(false);

  const [erro, setErro] = useState<string | null>(null);
  const [iniciando, setIniciando] = useState(true);
  const [temLanterna, setTemLanterna] = useState(false);
  const [lanternaOn, setLanternaOn] = useState(false);
  const [manual, setManual] = useState(false);
  const [codigoManual, setCodigoManual] = useState("");
  const [ultimoLido, setUltimoLido] = useState<string | null>(null);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    let cancelado = false;
    let scanner: Html5Qrcode | null = null;

    const iniciar = (async () => {
      if (!window.isSecureContext) {
        throw new Error("A câmera só funciona em HTTPS (ou localhost).");
      }
      const { Html5Qrcode, Html5QrcodeSupportedFormats: F } = await import("html5-qrcode");
      if (cancelado) return;

      scanner = new Html5Qrcode(elementId, {
        verbose: false,
        formatsToSupport: [
          F.EAN_13,
          F.EAN_8,
          F.UPC_A,
          F.UPC_E,
          F.CODE_128,
          F.CODE_39,
          F.ITF,
          F.QR_CODE,
        ],
        // Usa o BarcodeDetector nativo (Android/Chrome) quando disponível: bem mais rápido
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      });
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        {
          fps: 12,
          qrbox: (w, h) => ({
            width: Math.floor(Math.min(w * 0.85, 380)),
            height: Math.floor(Math.min(h * 0.45, 240)),
          }),
          videoConstraints: {
            facingMode: "environment",
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        (decodedText) => {
          const code = decodedText.trim();
          if (!code || finalizadoRef.current) return;
          const agora = Date.now();
          const ultimo = ultimoRef.current;
          if (ultimo.code === code && agora - ultimo.at < MESMO_CODIGO_INTERVALO_MS) return;
          ultimoRef.current = { code, at: agora };

          feedback();
          setUltimoLido(code);
          if (!continuous) finalizadoRef.current = true;
          onDetectedRef.current(code);
        },
        () => {
          /* nenhum código neste frame */
        },
      );

      if (cancelado) return;
      setIniciando(false);
      try {
        setTemLanterna(scanner.getRunningTrackCameraCapabilities().torchFeature().isSupported());
      } catch {
        setTemLanterna(false);
      }
    })();

    iniciar.catch((e: unknown) => {
      if (cancelado) return;
      setIniciando(false);
      const msg = e instanceof Error ? e.message : String(e);
      if (/NotAllowed|Permission/i.test(msg)) {
        setErro("Permissão da câmera negada. Libere o acesso à câmera nas configurações do navegador.");
      } else if (/NotFound|Requested device not found/i.test(msg)) {
        setErro("Nenhuma câmera encontrada neste aparelho.");
      } else {
        setErro(msg || "Não foi possível abrir a câmera.");
      }
      setManual(true);
    });

    return () => {
      cancelado = true;
      void iniciar.finally(() => {
        if (scanner) void pararComSeguranca(scanner);
      });
    };
  }, [elementId, continuous]);

  async function alternarLanterna() {
    const scanner = scannerRef.current;
    if (!scanner) return;
    try {
      await scanner.getRunningTrackCameraCapabilities().torchFeature().apply(!lanternaOn);
      setLanternaOn(!lanternaOn);
    } catch {
      setTemLanterna(false);
    }
  }

  function enviarManual(e: React.FormEvent) {
    e.preventDefault();
    const code = codigoManual.trim();
    if (!code) return;
    setCodigoManual("");
    if (!continuous) finalizadoRef.current = true;
    onDetectedRef.current(code);
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-modal="true">
      <div className="pt-safe flex items-center justify-between gap-2 px-4 py-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          className="grid size-12 place-items-center rounded-full bg-white/15 active:bg-white/30"
          aria-label="Fechar câmera"
        >
          <X className="size-7" />
        </button>
      </div>

      <div className="relative flex-1 overflow-hidden">
        <div id={elementId} className="leitor-camera absolute inset-0" />
        {iniciando && (
          <div className="absolute inset-0 grid place-items-center text-white/80">Abrindo câmera…</div>
        )}
        {erro && (
          <div className="absolute inset-x-4 top-6 rounded-2xl bg-red-600/95 p-4 text-base font-medium">{erro}</div>
        )}
        {ultimoLido && continuous && (
          <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-emerald-600/95 p-3 text-center font-mono text-lg">
            ✓ {ultimoLido}
          </div>
        )}
      </div>

      <div className="pb-safe bg-black px-4 pt-3">
        {manual ? (
          <form onSubmit={enviarManual} className="mb-3 flex gap-2">
            <input
              autoFocus
              value={codigoManual}
              onChange={(e) => setCodigoManual(e.target.value)}
              inputMode="text"
              autoCapitalize="characters"
              placeholder="Digite o código"
              className="h-14 min-w-0 flex-1 rounded-xl bg-white px-4 font-mono text-lg text-neutral-900 outline-none"
            />
            <button type="submit" className="h-14 rounded-xl bg-brand-500 px-5 text-lg font-semibold text-black active:bg-brand-600">
              OK
            </button>
          </form>
        ) : null}
        <div className="mb-3 flex gap-2">
          <button
            type="button"
            onClick={() => setManual((m) => !m)}
            className="flex h-14 flex-1 items-center justify-center gap-2 rounded-xl bg-white/15 text-base font-medium active:bg-white/30"
          >
            <Keyboard className="size-6" /> {manual ? "Ocultar teclado" : "Digitar código"}
          </button>
          {temLanterna && (
            <button
              type="button"
              onClick={alternarLanterna}
              className="flex h-14 w-20 items-center justify-center rounded-xl bg-white/15 active:bg-white/30"
              aria-label="Lanterna"
            >
              {lanternaOn ? <FlashlightOff className="size-6" /> : <Flashlight className="size-6" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
