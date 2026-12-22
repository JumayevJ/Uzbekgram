import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { serverUrl } from './server-url';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, type Theme } from './ui';

type Attempt = { attemptId: string; resendAfter: number };
type Props = {
  colors: Theme;
  server: string;
  defaultServer: string;
  onServerChange: (server: string) => void;
  start: (origin: string, email: string) => Promise<Attempt>;
  verify: (origin: string, attemptId: string, code: string) => Promise<void>;
};

export default function EmailSignIn({ colors, server, defaultServer, onServerChange, start, verify }: Props) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [attempt, setAttempt] = useState<(Attempt & { origin: string }) | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
  const [showServer, setShowServer] = useState(false);
  const [shortWindow,setShortWindow] = useState(false);
  const codeInput = useRef<TextInput>(null);

  useEffect(() => {
    if (!attempt) return;
    const timer = setTimeout(() => codeInput.current?.focus(), 150);
    return () => clearTimeout(timer);
  }, [attempt]);

  useEffect(() => {
    if (!resendAt) return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) setResendAt(0);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);

  async function sendCode() {
    if (busy || (attempt && seconds > 0)) return;
    setBusy(true);
    setError('');
    try {
      const address = email.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new Error('To‘g‘ri email manzilini kiriting.');
      const origin = attempt?.origin ?? serverUrl(server || defaultServer, __DEV__);
      const next = await start(origin, address);
      setAttempt({ ...next, origin });
      setSeconds(next.resendAfter);
      setResendAt(Date.now() + next.resendAfter * 1000);
      setCode('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Kod yuborilmadi.');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!attempt) {
      await sendCode();
      return;
    }
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError('');
    try {
      await verify(attempt.origin, attempt.attemptId, code);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Kodni tasdiqlab bo‘lmadi.');
    } finally {
      setBusy(false);
    }
  }

  function changeEmail() {
    setAttempt(null);
    setCode('');
    setError('');
    setFocused(false);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={insets.top} style={styles.flex} onLayout={event=>setShortWindow(event.nativeEvent.layout.height < 510)}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.screen,shortWindow&&styles.shortScreen]}>
        <View style={styles.column}>
          {shortWindow ? <View style={styles.shortBrand}>
            <Image source={require('./assets/icon.png')} style={styles.smallLogo} accessible={false}/>
            <Text accessibilityRole="header" style={[styles.wordmark,{color:colors.text}]}>{attempt?'Kodni tasdiqlang':'Email orqali kiring'}</Text>
          </View> : <View style={[styles.hero, attempt && styles.heroCompact, { backgroundColor: colors.hero }]}>
            <View importantForAccessibility="no" style={[styles.circle, { borderColor: colors.heroDetail }]} />
            <View style={[styles.brand, attempt && styles.brandCompact]}>
              <Image source={require('./assets/icon.png')} style={styles.logo} accessible={false} />
              <Text style={[styles.wordmark, { color: colors.onHero }]}>Uzbekgram</Text>
            </View>
            <Text accessibilityRole="header" style={[styles.title, attempt && styles.titleCompact, { color: colors.onHero }]}>
              {attempt ? 'Emailingizni tekshiring' : 'Email orqali kiring'}
            </Text>
            <Text style={[styles.description, { color: colors.heroMuted }]}>
              {attempt ? 'Emailingizga 6 xonali kirish kodi yuborildi.' : 'Bir martalik kod bilan kiring yoki hisob yarating.'}
            </Text>
          </View>}

          <View style={[styles.card, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            {attempt ? (
              <>
                <Text style={[styles.label, { color: colors.text }]}>Kirish kodi</Text>
                <Text selectable style={[styles.email, { color: colors.accent }]}>{email.trim()}</Text>
                <View style={styles.codeField}>
                  <TextInput
                    ref={codeInput} accessibilityLabel="Kirish kodi" value={code}
                    onChangeText={value => { if (busy) return; setCode(value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                    keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code"
                    returnKeyType="done" onSubmitEditing={() => void submit()} caretHidden style={styles.codeInput}
                  />
                  <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.cells}>
                    {Array.from({ length: 6 }, (_, index) => (
                      <View key={index} style={[styles.cell, {
                        backgroundColor: code[index] ? colors.mine : colors.field,
                        borderColor: focused && index === Math.min(code.length, 5) ? colors.accent : colors.line,
                      }]}>
                        <Text style={[styles.digit, { color: code[index] ? colors.text : colors.muted }]}>{code[index] ?? '·'}</Text>
                      </View>
                    ))}
                  </View>
                </View>

              </>
            ) : (
              <>
                <Text style={[styles.label, { color: colors.text }]}>Email manzili</Text>
                <View style={[styles.field, { backgroundColor: colors.field, borderColor: focused ? colors.accent : colors.line }]}>
                  <Icon name="mail" color={colors.muted} size={19} />
                  <TextInput
                    accessibilityLabel="Email manzili" value={email} onChangeText={value => { if (!busy) setEmail(value); }}
                    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} keyboardType="email-address"
                    textContentType="emailAddress" autoComplete="email" autoCapitalize="none" autoCorrect={false}
                    maxLength={254} placeholder="siz@example.com" placeholderTextColor={colors.muted}
                    returnKeyType="go" onSubmitEditing={() => void sendCode()} style={[styles.input, { color: colors.text }]}
                  />
                </View>
              </>
            )}
            {!!error && <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger, backgroundColor: colors.dangerBg }]}>{error}</Text>}
            <Button
              theme={colors} label={busy ? 'Kuting…' : attempt ? 'Kodni tasdiqlash' : 'Kod yuborish'}
              icon={attempt ? 'check' : 'arrow-right'} variant="primary" busy={busy}
              disabled={attempt ? code.length !== 6 : !email.trim()} onPress={() => void submit()}
            />
            {attempt && <Text style={[styles.hint, { color: colors.muted }]}>Xat kelmasa, spam papkasini ham tekshiring.</Text>}
            {attempt && <View style={styles.codeActions}>
              <Button theme={colors} label="Emailni o‘zgartirish" onPress={changeEmail} disabled={busy} style={styles.link} />
              <Button theme={colors} label={seconds ? `Qayta yuborish (${seconds} s)` : 'Kodni qayta yuborish'} onPress={() => void sendCode()} disabled={busy || seconds > 0} style={styles.link} />
            </View>}
          </View>

          {!attempt && <>
            <Button theme={colors} label={showServer ? 'Server sozlamalarini yopish' : 'Server sozlamalari'} icon="settings" disabled={busy} onPress={() => setShowServer(value => !value)} style={styles.settings} />
            {showServer && <View style={[styles.card, { backgroundColor: colors.panel, borderColor: colors.line }]}>
              <Text style={[styles.label, { color: colors.text }]}>HTTPS server manzili</Text>
              <View style={[styles.field, { backgroundColor: colors.field, borderColor: colors.line }]}>
                <Icon name="globe" color={colors.muted} size={19} />
                <TextInput accessibilityLabel="HTTPS server manzili" value={server} onChangeText={onServerChange} editable={!busy} keyboardType="url" autoCapitalize="none" autoCorrect={false} style={[styles.input, { color: colors.text }]} />
              </View>
              <Button theme={colors} label="Standart manzilni tiklash" icon="rotate-ccw" disabled={busy} onPress={() => { onServerChange(defaultServer); setError(''); }} />
            </View>}
          </>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 24 },
  shortScreen: { justifyContent: 'flex-start', paddingVertical: 8 },
  shortBrand: {flexDirection:'row',alignItems:'center',gap:9},
  smallLogo: {width:30,height:30,borderRadius:9},
  column: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: 12 },
  hero: { borderRadius: 28, padding: 24, paddingBottom: 27, gap: 10, overflow: 'hidden' },
  heroCompact: { padding: 19, paddingBottom: 20, gap: 7 },
  circle: { position: 'absolute', right: -105, top: -97, width: 255, height: 255, borderWidth: 33, borderRadius: 128 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  brandCompact: { marginBottom: 3 },
  logo: { width: 38, height: 38, borderRadius: 12 },
  wordmark: { fontSize: 16, fontWeight: '800', letterSpacing: 0.15 },
  title: { fontSize: 31, fontWeight: '800', letterSpacing: -0.8 },
  titleCompact: { fontSize: 27 },
  description: { fontSize: 15, lineHeight: 22, maxWidth: 312 },
  card: { borderRadius: 24, borderWidth: 1, padding: 17, gap: 12 },
  label: { fontSize: 15, fontWeight: '700' },
  email: { fontSize: 14, lineHeight: 20 },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, gap: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 50, fontSize: 16, paddingVertical: 8 },
  codeField: { minHeight: 54, justifyContent: 'center' },
  cells: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, minHeight: 54, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  digit: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'], paddingVertical: 6 },
  codeInput: { ...StyleSheet.absoluteFillObject, color: 'transparent', fontSize: 20 },
  error: { fontSize: 14, lineHeight: 21, padding: 11, borderRadius: 12 },
  hint: { fontSize: 13, lineHeight: 19 },
  codeActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  link: { flexGrow: 1, paddingHorizontal: 5 },
  settings: { alignSelf: 'center' },
});
