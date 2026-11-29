'use client';
import '../../../packages/kit/src/voice/voice.css';
import { useEffect } from 'react';
import { configureVoice, placeCall } from '../../../packages/kit/src/voice/client.ts';
import { VoiceDock } from './VoiceDock';

// The browser phone on every portal page (0011, kit voice): incoming calls on the shared line ring here, and Call buttons
// place calls through it with the shared line's number. Never the staff member's own number.
configureVoice({ endpoint: '/api/phone/voice', appName: 'almash-hub' });
export function PortalPhone() { return <VoiceDock />; }

/** A Call button: a number on the hub, or a business's call intent (opened from that business's Call button). */
export function CallButton({ number, intent, name, label = 'Call', auto = false }: { number?: string; intent?: string; name?: string | null; label?: string; auto?: boolean }) {
  useEffect(() => { if (auto && intent) void placeCall({ intent, name }); }, [auto, intent, name]);
  return <button type="button" className="btn btn--primary btn--sm" data-testid="call-button" onClick={() => void placeCall({ number, intent, name })}>{label}</button>;
}
