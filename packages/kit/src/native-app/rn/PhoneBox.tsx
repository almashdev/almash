import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { formatPhone, phoneOf, type GateKind, type GateWords } from '../../leads/model';
import { Button, Field, Sheet } from './ui';
import { space, type, useTheme } from './theme';

/** The phone box in the app (REQ-123): the same rules and words as the website's (leads/gate.tsx). `onPhone` sends the number
 *  and answers a message when it was refused. No `onSkip`: the brand does not offer a skip. */
export function PhoneBox({ open, kind, words: w, onPhone, onSkip, onSignIn, onClose }: { open: boolean; kind: GateKind; words: GateWords; onPhone: (phone: string, offers: boolean) => Promise<string | null>; onSkip?: () => void; onSignIn: () => void; onClose: () => void }) {
  const { c } = useTheme();
  const [phone, setPhone] = useState(''), [offers, setOffers] = useState(false), [bad, setBad] = useState<string | undefined>(undefined), [busy, setBusy] = useState(false);
  const send = async () => {
    if (!phoneOf(phone)) { setBad(w.bad); return; }
    setBusy(true); setBad(undefined);
    const no = await onPhone(phone, offers).catch(() => w.failed);
    setBusy(false);
    if (no) setBad(no);
  };
  return (
    <Sheet open={open} onClose={onClose} title={w.title}>
      <Text style={{ color: c.text, fontSize: type.body }}>{w.why[kind]}</Text>
      <Field label={w.label} value={phone} onChangeText={(x) => { setPhone(formatPhone(x)); setBad(undefined); }} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" error={bad} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <Text style={{ flex: 1, color: c.text, fontSize: type.small }}>{w.offers}</Text>
        <Switch style={{ alignSelf: 'center' }} value={offers} onValueChange={setOffers} accessibilityLabel={w.offers} trackColor={{ true: c.ink, false: c.surface }} />
      </View>
      <Button title={w.send} onPress={send} busy={busy} />
      <Button title={w.signIn} kind="quiet" onPress={onSignIn} />
      {onSkip ? <Button title={w.skip} kind="quiet" onPress={onSkip} /> : null}
      <Text style={{ color: c.text2, fontSize: type.small }}>{w.use}</Text>
    </Sheet>
  );
}
