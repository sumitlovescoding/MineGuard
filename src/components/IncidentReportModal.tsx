import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, MapPin, Save, Send, Trash2, Upload, WifiOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useUi } from '../context/UiContext';
import type { MediaAttachment, Severity, ViolationCategory } from '../types/models';
import { cn, fileToCompressedDataUrl, uid } from '../utils/format';
import { FieldLabel, Modal, btnAccent, btnPrimary, btnSecondary, inputCls } from './EditorialPrimitives';

const CATEGORIES: ViolationCategory[] = [
  'PPE Non-Compliance',
  'Slope Stability',
  'Ventilation & Gas',
  'Haul Road Traffic',
  'Blasting Protocol',
  'Electrical Safety',
  'Conveyor Guarding',
  'Water Discharge',
  'Dust Suppression',
  'Contractor Induction',
];

interface IncidentReportModalProps {
  open: boolean;
  onClose: () => void;
  defaultMineId?: string;
}

export function IncidentReportModal({ open, onClose, defaultMineId }: IncidentReportModalProps) {
  const { state, currentUser, isOnlineEffective, createIncident } = useApp();
  const { notify } = useUi();

  const initialMine = defaultMineId || currentUser?.assignedMineId || state.mines[0].id;
  const [mineId, setMineId] = useState(initialMine);
  const zonesForMine = state.zones.filter((z) => z.mineId === mineId);
  const [zoneId, setZoneId] = useState(zonesForMine[0]?.id || state.zones[0].id);
  const [category, setCategory] = useState<ViolationCategory>('PPE Non-Compliance');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<Severity>('high');
  const [immediateAction, setImmediateAction] = useState('');
  const [lat, setLat] = useState(String(zonesForMine[0]?.lat || 23.7461));
  const [lng, setLng] = useState(String(zonesForMine[0]?.lng || 86.4212));
  const [gpsSource, setGpsSource] = useState<'browser_gps' | 'manual' | 'zone_default'>('zone_default');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [attachments, setAttachments] = useState<MediaAttachment[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  // Sync zone when mine changes
  useEffect(() => {
    const zlist = state.zones.filter((z) => z.mineId === mineId);
    if (zlist.length > 0 && !zlist.some((z) => z.id === zoneId)) {
      setZoneId(zlist[0].id);
      if (gpsSource === 'zone_default') {
        setLat(zlist[0].lat.toFixed(5));
        setLng(zlist[0].lng.toFixed(5));
      }
    }
  }, [mineId, state.zones, zoneId, gpsSource]);

  useEffect(() => {
    if (!open) {
      stopCamera();
    }
  }, [open]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const startCamera = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        notify(
          'Camera Unsupported',
          'Use the file upload button or attach a photo from your device.',
          'warning',
        );
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (!mounted.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      });
    } catch {
      notify(
        'Camera Permission Denied',
        'Browser camera unavailable; please upload an image file instead.',
        'warning',
      );
    }
  };

  const capturePhoto = () => {
    const v = videoRef.current;
    if (!v?.videoWidth) return notify('Waiting for camera', 'Try again once the preview is visible.', 'info');
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1200 / Math.max(v.videoWidth, v.videoHeight));
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    setAttachments((prev) => [
      ...prev,
      {
        id: uid('IMG'),
        name: `field-capture-${prev.length + 1}.jpg`,
        mimeType: 'image/jpeg',
        dataUrl,
        capturedAt: state.currentTimeIso,
      },
    ]);
    stopCamera();
    notify('Photo Captured', 'Camera frame attached to incident report.', 'success');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const added: MediaAttachment[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/') || file.size > 12000000)
          throw Error('Select a photo up to 12 MB.');
        const dataUrl = await fileToCompressedDataUrl(file);
        added.push({
          id: uid('IMG'),
          name: file.name,
          mimeType: file.type || 'image/jpeg',
          dataUrl,
          capturedAt: state.currentTimeIso,
          sizeBytes: file.size,
        });
      }
      setAttachments((prev) => [...prev, ...added]);
      notify('Image Attached', `${added.length} file(s) previewed and ready.`, 'success');
      e.target.value = '';
    } catch {
      notify('Image read failed', 'Choose a different image.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      notify('GPS Unavailable', 'Enter coordinates manually using the fallback fields.', 'warning');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setGpsSource('browser_gps');
        setGpsLoading(false);
        notify(
          'GPS Locked',
          `Coordinates captured (±${Math.round(pos.coords.accuracy)}m accuracy).`,
          'success',
        );
      },
      () => {
        setGpsLoading(false);
        notify(
          'GPS Permission Declined',
          'Fallback coordinates retained — you may edit them manually.',
          'warning',
        );
      },
      { enableHighAccuracy: true, timeout: 6000 },
    );
  };

  const handlePrefillDemo = () => {
    setMineId('mine-jhr');
    setZoneId('zn-jhr-a');
    setCategory('PPE Non-Compliance');
    setSeverity('high');
    setTitle('Worker operating without required PPE in Bench 3 haul zone');
    setDescription(
      'Contract loader operator observed inside active Bench 3 East Face without safety helmet chin-strap or P2 dust respirator during dry muck loading shift.',
    );
    setImmediateAction(
      'Halted loading cycle, escorted worker behind safe berm, issued spare PPE kit, notified site overman.',
    );
    setLat('23.74642');
    setLng('86.42168');
    setGpsSource('manual');
    notify(
      'Demo Scenario Loaded',
      'Review fields, attach photo if desired, and click Submit Report.',
      'info',
    );
  };

  const handleSubmit = async (asDraft: boolean) => {
    if (!title.trim()) {
      notify('Title Required', 'Enter a brief incident title before saving.', 'error');
      return;
    }
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (!lat.trim() || !lng.trim() || !(Math.abs(parsedLat) <= 90 && Math.abs(parsedLng) <= 180)) {
      notify('Invalid Coordinates', 'Provide valid numeric latitude and longitude.', 'error');
      return;
    }

    if (attachments.length > 6 || attachments.reduce((n, a) => n + (a.dataUrl?.length || 0), 0) > 5500000)
      return notify(
        'Too many photos',
        'Use at most six photos under 4 MB combined after compression.',
        'error',
      );
    setSubmitting(true);
    try {
      const res = await createIncident({
        mineId,
        zoneId,
        title: title.trim(),
        description: description.trim() || 'Field observation logged without extended narrative.',
        category,
        severity,
        status: 'Open',
        reportedByUserId: currentUser?.id || 'usr-so',
        reportedByName: currentUser?.name || 'Meera Das',
        reportedByRole: currentUser?.role || 'safety_officer',
        reportedAt: new Date(Date.now() + state.offsetHours * 3600000).toISOString(),
        lat: parsedLat,
        lng: parsedLng,
        gpsSource,
        immediateAction: immediateAction.trim() || 'No immediate action recorded.',
        attachments,
        isDraft: asDraft,
      });

      if (res.queued) {
        notify(
          `Saved to queue (${res.queued.localRef})`,
          'Stored locally in IndexedDB. Go online and press Sync Now to merge into dashboards.',
          'warning',
        );
      } else if (asDraft) {
        notify('Draft Saved', `${res.incident?.referenceCode} saved locally for completion.`, 'info');
      } else {
        notify(
          `Incident Reported · ${res.incident?.referenceCode}`,
          'Corporate Admin and Mine Manager dashboards updated automatically.',
          'success',
        );
      }

      setTitle('');
      setDescription('');
      setImmediateAction('');
      setAttachments([]);
      onClose();
    } catch {
      notify('Report not saved', 'Check browser storage and try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Steps 01–03 · Field Safety Reporting"
      title="Report Safety Incident"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {!isOnlineEffective && (
          <div className="bg-critical-light border border-critical/35 px-4 py-3 flex items-center gap-3 text-critical-dark">
            <WifiOff className="w-4 h-4 shrink-0" />
            <div className="text-xs leading-relaxed">
              <strong>Offline mode active.</strong> Submitted reports will be queued locally in IndexedDB
              until you press Sync Now while online.
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 hairline-b">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-600">
            Officer: <span className="text-carbon font-semibold">{currentUser?.name}</span> ·{' '}
            {currentUser?.badgeNumber}
          </p>
          <button
            type="button"
            onClick={handlePrefillDemo}
            className="font-mono text-[10px] uppercase tracking-[0.12em] text-ember hover:underline"
          >
            Load Step 1 PPE Violation Demo
          </button>
        </div>

        {/* Camera & Image upload */}
        <div className="bg-limestone-100 border border-carbon/15 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-carbon font-semibold">
              Photographic Evidence ({attachments.length})
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={startCamera} className={btnSecondary}>
                <Camera className="w-3.5 h-3.5" /> Camera
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()} className={btnSecondary}>
                <Upload className="w-3.5 h-3.5" /> Upload Image
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
          </div>

          {cameraOpen && (
            <div className="mb-3 bg-carbon p-2 relative">
              <video ref={videoRef} playsInline muted className="w-full max-h-60 object-cover bg-black" />
              <div className="flex items-center justify-between mt-2">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-1.5 text-xs text-limestone-300 hover:text-paper"
                >
                  <X className="w-4 h-4 inline mr-1" /> Cancel
                </button>
                <button type="button" onClick={capturePhoto} className={btnAccent}>
                  <CheckCircle2 className="w-3.5 h-3.5" /> Capture Frame
                </button>
              </div>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {attachments.map((att) => (
                <div key={att.id} className="relative group border border-carbon/20 bg-paper">
                  <img src={att.dataUrl} alt={att.name} className="w-full h-24 object-cover" />
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                    className="absolute top-1 right-1 p-1 bg-carbon/80 text-paper hover:bg-critical transition-colors"
                    aria-label="Remove attachment"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                  <div className="px-1.5 py-1 text-[10px] font-mono truncate text-carbon/70">{att.name}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel required>Mine Site</FieldLabel>
            <select value={mineId} onChange={(e) => setMineId(e.target.value)} className={inputCls}>
              {state.mines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel required>Operational Zone</FieldLabel>
            <select
              value={zoneId}
              onChange={(e) => {
                setZoneId(e.target.value);
                const z = state.zones.find((x) => x.id === e.target.value);
                if (z) {
                  setLat(z.lat.toFixed(5));
                  setLng(z.lng.toFixed(5));
                  setGpsSource('zone_default');
                }
              }}
              className={inputCls}
            >
              {zonesForMine.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.code} — {z.name} ({z.type})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel required>Violation Category</FieldLabel>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ViolationCategory)}
              className={inputCls}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel required>Severity</FieldLabel>
            <div className="grid grid-cols-2 min-[370px]:grid-cols-4 gap-1.5">
              {(['low', 'medium', 'high', 'critical'] as Severity[]).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverity(sev)}
                  className={cn(
                    'py-2 text-[11px] font-mono uppercase border transition-colors',
                    severity === sev
                      ? sev === 'critical'
                        ? 'bg-critical border-critical text-paper'
                        : sev === 'high'
                          ? 'bg-ember border-ember text-paper'
                          : sev === 'medium'
                            ? 'bg-ochre border-ochre text-paper'
                            : 'bg-forest border-forest text-paper'
                      : 'bg-limestone-50 border-carbon/20 text-carbon hover:bg-limestone-200',
                  )}
                >
                  {sev}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <FieldLabel required>Incident Title</FieldLabel>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Worker operating without required PPE in Bench 3"
            className={inputCls}
          />
        </div>

        <div>
          <FieldLabel>Detailed Description</FieldLabel>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe hazard, personnel involved, equipment ID, and observable risk conditions..."
            className={inputCls}
          />
        </div>

        <div>
          <FieldLabel>Immediate Containment Action Taken</FieldLabel>
          <input
            type="text"
            value={immediateAction}
            onChange={(e) => setImmediateAction(e.target.value)}
            placeholder="e.g., Work halted, PPE issued, supervisor briefed"
            className={inputCls}
          />
        </div>

        {/* GPS coordinates */}
        <div className="bg-limestone-100 border border-carbon/15 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-carbon font-semibold flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-ember" /> Geolocation ({gpsSource.replace('_', ' ')})
            </span>
            <button
              type="button"
              onClick={handleCaptureGps}
              disabled={gpsLoading}
              className="px-3 py-1.5 bg-carbon text-paper font-mono text-[10px] uppercase tracking-wider hover:bg-ember transition-colors"
            >
              {gpsLoading ? 'Acquiring GPS…' : 'Capture Browser GPS'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Latitude</FieldLabel>
              <input
                type="text"
                value={lat}
                onChange={(e) => {
                  setLat(e.target.value);
                  setGpsSource('manual');
                }}
                className={cn(inputCls, 'font-mono text-xs')}
              />
            </div>
            <div>
              <FieldLabel>Longitude</FieldLabel>
              <input
                type="text"
                value={lng}
                onChange={(e) => {
                  setLng(e.target.value);
                  setGpsSource('manual');
                }}
                className={cn(inputCls, 'font-mono text-xs')}
              />
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="pt-4 hairline-t flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono text-[10px] text-limestone-600 uppercase tracking-wider">
            Timestamp auto-stamped:{' '}
            {new Date(state.currentTimeIso).toLocaleTimeString('en-IN', { hour12: false })} local time
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting || uploading || gpsLoading}
              onClick={() => handleSubmit(true)}
              className={btnSecondary}
            >
              <Save className="w-3.5 h-3.5" /> Save Draft
            </button>
            <button
              type="button"
              disabled={submitting || uploading || gpsLoading}
              onClick={() => handleSubmit(false)}
              className={isOnlineEffective ? btnAccent : btnPrimary}
            >
              {isOnlineEffective ? <Send className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnlineEffective ? 'Submit Report' : 'Queue Offline Report'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
