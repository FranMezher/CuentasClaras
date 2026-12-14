// Link de invitación: cuentasclaras.app/u/<código>.
// Muestra el grupo y, si hay invitados sin cuenta, deja quedarse con uno de esos lugares.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Avatar, Btn, Header, List, Screen, SectionLabel, T } from '@/components/ui';
import { setPref } from '@/lib/prefs';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/state/store';
import { useAppTheme } from '@/theme/theme';

type Preview = { id: string; name: string; emoji: string | null; member_count: number; already_member: boolean; guests: { id: string; display_name: string }[] };

export default function JoinGroup() {
  const { c } = useAppTheme();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { signedIn, mode, refresh, flash } = useStore();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [claim, setClaim] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!signedIn || !supabase || !code) return;
    setPref('pendingInvite', null);
    supabase.rpc('group_preview', { p_invite_code: code }).then(({ data, error: e }) => {
      if (e) setError(e.message);
      else setPreview(data as Preview);
    });
  }, [signedIn, code]);

  if (mode === 'local') {
    return (
      <Screen header={<Header title="Invitación" back="" />} contentStyle={{ paddingTop: 24 }}>
        <T size={16} color={c.ink2}>
          Las invitaciones necesitan la app conectada a Supabase.
        </T>
      </Screen>
    );
  }
  if (!signedIn) {
    // Se guarda para volver acá después de ingresar.
    setPref('pendingInvite', code);
    return <Redirect href="/" />;
  }
  if (preview?.already_member) return <Redirect href={{ pathname: '/grupo/[id]', params: { id: preview.id } }} />;

  const join = async () => {
    setBusy(true);
    try {
      const { data, error: e } = await supabase!.rpc('join_group', { p_invite_code: code, p_claim_member: claim });
      if (e) throw new Error(e.message);
      await refresh();
      flash(`Te sumaste a ${preview?.name}`);
      router.replace({ pathname: '/grupo/[id]', params: { id: data as string } });
    } catch (e) {
      flash(e instanceof Error ? e.message : 'No pudimos sumarte al grupo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={<Header title="Invitación" back="Grupos" />}
      footer={preview && <Btn label={busy ? 'Sumándote…' : 'Unirme al grupo'} disabled={busy} onPress={join} />}
      contentStyle={{ gap: 22, paddingTop: 8 }}>
      {error ? (
        <T size={16} color={c.neg}>
          {error}
        </T>
      ) : !preview ? (
        <ActivityIndicator color={c.brand} style={{ marginTop: 40 }} />
      ) : (
        <>
          <View style={{ alignItems: 'center', gap: 10, padding: 20, borderRadius: 22, backgroundColor: c.surface }}>
            <T size={48} style={{ lineHeight: 60 }}>
              {preview.emoji ?? '👥'}
            </T>
            <T display w={700} size={26} style={{ textAlign: 'center' }}>
              Te invitaron a {preview.name}
            </T>
            <T size={14} color={c.ink2}>
              {preview.member_count} {preview.member_count === 1 ? 'persona' : 'personas'} en el grupo
            </T>
          </View>
          {preview.guests.length > 0 && (
            <View style={{ gap: 8 }}>
              <SectionLabel>¿Ya te sumaron sin cuenta? Elegí tu nombre</SectionLabel>
              <List>
                {[{ id: null as string | null, display_name: 'Ninguno, soy nuevo' }, ...preview.guests].map((g) => {
                  const on = claim === g.id;
                  return (
                    <Pressable
                      key={g.id ?? 'nuevo'}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => setClaim(g.id)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 14, minHeight: 56, backgroundColor: on ? c.brandSoft : c.surface }}>
                      {g.id ? <Avatar name={g.display_name} hue={85} /> : <View style={{ width: 34 }} />}
                      <T size={15} w={on ? 700 : 500} style={{ flex: 1 }}>
                        {g.display_name}
                      </T>
                    </Pressable>
                  );
                })}
              </List>
              <T size={13} color={c.ink2} style={{ paddingLeft: 4, lineHeight: 18 }}>
                Si elegís tu nombre, te quedás con los gastos que ya te cargaron.
              </T>
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
