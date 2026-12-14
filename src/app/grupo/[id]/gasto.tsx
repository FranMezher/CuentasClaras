// 06 · Cargar gasto, con 07 · Tipo de cambio como hoja inferior.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { Avatar, Btn, FieldError, Header, IconBtn, Note, Screen, Segmented, T, isIOS } from '@/components/ui';
import { CATEGORIES, categoryById, guessCategory, type CategoryId } from '@/lib/categories';
import { rateOptions, ratesUpdatedLabel, resolveRate, type RateKind } from '@/lib/currency';
import { calcExpense, type PayMode, type SplitMode } from '@/lib/expense';
import { CURRENCY_NAME, CURRENCY_SYMBOL, addDays, centsToStr, cleanAmountInput, money, numberToStr, parseCents, parseNumber, shortDay, today, type Currency } from '@/lib/format';
import { fullName, shortName, useGroup, useStore } from '@/state/store';
import { fonts, useAppTheme } from '@/theme/theme';

type Section = 'pay' | 'split' | 'cat' | 'date' | null;

/** Fila desplegable del formulario ("Pagó", "Dividido", "Categoría", "Fecha"). */
function Expandable({ icon, label, value, valueColor, open, onToggle, children }: { icon: IconName; label: string; value: string; valueColor?: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const { c } = useAppTheme();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 14 }}>
        <Icon name={icon} size={22} color={c.ink2} />
        <T size={16} style={{ flex: 1 }}>
          {label}
        </T>
        <T size={16} w={700} color={valueColor ?? c.ink}>
          {value}
        </T>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <Icon name="expand_more" size={22} color={c.ink2} />
        </View>
      </Pressable>
      {open && <View style={{ paddingHorizontal: 14, paddingBottom: 14, paddingTop: 2, gap: 10 }}>{children}</View>}
    </>
  );
}

function Chip({ on, onPress, children, dashed }: { on?: boolean; onPress: () => void; children: ReactNode; dashed?: boolean }) {
  const { c } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={{ height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1.5, borderStyle: dashed ? 'dashed' : 'solid', borderColor: on ? c.brand : c.line, backgroundColor: on ? c.brandSoft : c.surface, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {children}
    </Pressable>
  );
}

function SmallAmount({ value, onChange, prefix, suffix, width = 122 }: { value: string; onChange: (v: string) => void; prefix?: string; suffix?: string; width?: number }) {
  const { c } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 44, paddingHorizontal: 10, borderRadius: 12, backgroundColor: c.surface2, width }}>
      {!!prefix && (
        <T size={14} color={c.ink2}>
          {prefix}
        </T>
      )}
      <TextInput
        value={value}
        onChangeText={(t) => onChange(cleanAmountInput(t))}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={c.ink2}
        style={{ flex: 1, minWidth: 0, fontSize: 16, fontFamily: fonts.semibold, color: c.ink, textAlign: 'right', padding: 0 }}
      />
      {!!suffix && (
        <T size={14} color={c.ink2}>
          {suffix}
        </T>
      )}
    </View>
  );
}

export default function AddExpense() {
  const { c, tile } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const { addExpense, flash, profile } = useStore();

  const base: Currency = group?.baseCurrency ?? 'ARS';
  const [amountStr, setAmountStr] = useState('');
  const [cur, setCur] = useState<Currency>(base);
  const [curMenu, setCurMenu] = useState(false);
  const [desc, setDesc] = useState('');
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [payMode, setPayMode] = useState<PayMode>('single');
  const [payer, setPayer] = useState('yo');
  const [payAmts, setPayAmts] = useState<Record<string, string>>({});
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');
  const [included, setIncluded] = useState<Record<string, boolean>>({});
  const [pct, setPct] = useState<Record<string, string>>({});
  const [shares, setShares] = useState<Record<string, number>>({});
  const [exact, setExact] = useState<Record<string, string>>({});
  const [day, setDay] = useState(today());
  const [open, setOpen] = useState<Section>(null);
  const [tried, setTried] = useState(false);
  const [fxOpen, setFxOpen] = useState(false);
  const [fxKind, setFxKind] = useState<RateKind>('blue');
  const [manualRate, setManualRate] = useState('');
  const [busy, setBusy] = useState(false);

  if (!group) return <Redirect href="/grupos" />;

  const mem = group.members;
  const memberIds = mem.map((m) => m.id);
  const fx = resolveRate(cur, base, fxKind, parseNumber(manualRate));
  const calc = calcExpense({ memberIds, amountStr, currency: cur, rate: fx.rate, payMode, payer, payAmts, splitMode, included, pct, shares, exact });
  const foreign = cur !== base;
  const category = categoryById(cat ?? guessCategory(desc));
  const [catBg, catFg] = tile(category.hue);
  const sym = CURRENCY_SYMBOL[cur];
  const toggle = (s: Section) => setOpen((o) => (o === s ? null : s));
  const name = (mid: string) => shortName(mem.find((m) => m.id === mid));
  const rateTxt = fx.rate ? money(Math.round(fx.rate * 100), base) : '';

  const changeSplit = (mode: SplitMode) => {
    const n = memberIds.length;
    if (mode === 'pct' && !memberIds.some((m) => pct[m])) {
      const each = Math.floor(10000 / n) / 100;
      setPct(Object.fromEntries(memberIds.map((m, i) => [m, numberToStr(i === n - 1 ? 100 - each * (n - 1) : each)])));
    }
    const amt = parseCents(amountStr);
    if (mode === 'exact' && amt && !memberIds.some((m) => exact[m])) {
      const each = Math.floor(amt / n);
      setExact(Object.fromEntries(memberIds.map((m, i) => [m, centsToStr(i === n - 1 ? amt - each * (n - 1) : each)])));
    }
    setSplitMode(mode);
  };

  const save = async () => {
    if (busy) return;
    if (!calc.ok) {
      setTried(true);
      if (calc.splitError) setOpen('split');
      else if (calc.payError) setOpen('pay');
      return;
    }
    setBusy(true);
    try {
      await addExpense(group.id, {
        description: desc.trim() || category.label,
        category: category.id,
        amount: calc.amount,
        currency: cur,
        rate: fx.rate ?? 1,
        rateLabel: foreign ? fx.label : null,
        rateSource: foreign ? fx.source : null,
        payers: calc.payers,
        split: calc.split,
        splitMode,
        spentOn: day,
      });
      flash('Gasto guardado');
      router.back();
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Algo salió mal. Probá de nuevo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const opts = rateOptions(cur);
  const curChoices = [...new Set<Currency>([base, 'ARS', 'USD', 'CLP', 'BRL'])];

  return (
    <Screen
      topInset={!isIOS}
      header={<Header title="Nuevo gasto" subtitle={`${group.emoji} ${group.name}`} close />}
      footer={<Btn label={busy ? 'Guardando…' : calc.ok && foreign ? `Guardar · ${money(calc.baseAmount, base)}` : 'Guardar gasto'} disabled={busy} onPress={save} />}
      contentStyle={{ gap: 14 }}>
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Moneda" onPress={() => setCurMenu(!curMenu)} style={{ height: 44, paddingLeft: 16, paddingRight: 10, borderRadius: 22, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <T size={15} w={700}>
            {cur}
          </T>
          <Icon name="expand_more" size={20} color={c.ink} />
        </Pressable>
        {curMenu && (
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            {curChoices.map((code) => (
              <Pressable
                key={code}
                accessibilityRole="button"
                onPress={() => {
                  setCur(code);
                  setCurMenu(false);
                }}
                style={{ height: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: code === cur ? c.brand : c.line, backgroundColor: code === cur ? c.brandSoft : c.surface, alignItems: 'center', justifyContent: 'center' }}>
                <T size={14} w={700}>
                  {code}
                </T>
                <T size={11} color={c.ink2}>
                  {CURRENCY_NAME[code]}
                </T>
              </Pressable>
            ))}
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6, maxWidth: '100%' }}>
          <T display w={600} size={30} color={c.ink2}>
            {sym}
          </T>
          <TextInput
            value={amountStr}
            onChangeText={(t) => setAmountStr(cleanAmountInput(t))}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={c.ink2}
            accessibilityLabel="Monto"
            autoFocus
            selectionColor={c.brand}
            style={{ minWidth: 50, maxWidth: 280, fontSize: 60, fontFamily: fonts.display, color: c.ink, padding: 0 }}
          />
        </View>
        {tried && calc.amountError && <FieldError>Ingresá un monto para guardar el gasto.</FieldError>}
        {foreign && (
          <Pressable
            accessibilityRole="button"
            onPress={() => setFxOpen(true)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 6, paddingLeft: 12, paddingRight: 8, borderRadius: 14, borderWidth: 1.5, borderColor: !fx.rate && tried ? c.neg : 'transparent', backgroundColor: fx.rate ? c.surface : c.negSoft }}>
            <Icon name={fx.rate ? 'currency_exchange' : 'error'} size={20} color={fx.rate ? c.ink2 : c.neg} />
            <View>
              <T size={15} w={700}>
                {fx.rate ? `≈ ${money(calc.baseAmount, base)}` : 'Falta el tipo de cambio'}
              </T>
              <T size={12} w={650} color={fx.rate ? c.ink2 : c.neg}>
                {fx.rate ? `${fx.label} ${rateTxt}` : 'Tocá para escribirlo a mano'}
              </T>
            </View>
            <Icon name="chevron_right" size={20} color={c.ink2} />
          </Pressable>
        )}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: 16, padding: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Categoría" onPress={() => toggle('cat')} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: catBg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={category.icon} size={22} color={catFg} />
        </Pressable>
        <TextInput
          value={desc}
          onChangeText={setDesc}
          placeholder="Descripción (ej. Nafta)"
          placeholderTextColor={c.ink2}
          style={{ flex: 1, minWidth: 0, height: 44, fontSize: 17, color: c.ink, fontFamily: fonts.regular }}
        />
      </View>

      <View style={{ backgroundColor: c.surface, borderRadius: 18, overflow: 'hidden' }}>
        <Expandable
          icon="account_balance_wallet"
          label="Pagó"
          value={payMode === 'single' ? name(payer) : `Varios · ${Object.keys(calc.payers).length || Object.values(payAmts).filter((v) => parseCents(v) > 0).length}`}
          valueColor={tried && calc.payError ? c.neg : undefined}
          open={open === 'pay'}
          onToggle={() => toggle('pay')}>
          <Segmented
            height={38}
            options={[
              ['single', 'Una persona'],
              ['multi', 'Varios'],
            ]}
            value={payMode}
            onChange={setPayMode}
          />
          {payMode === 'single' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {mem.map((m) => (
                <Chip key={m.id} on={payer === m.id} onPress={() => setPayer(m.id)}>
                  <View style={{ marginLeft: -8 }}>
                    <Avatar name={fullName(m, profile)} hue={m.hue} size={32} />
                  </View>
                  <T size={15} w={650}>
                    {shortName(m)}
                  </T>
                </Chip>
              ))}
            </View>
          ) : (
            <>
              {mem.map((m) => (
                <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}>
                  <Avatar name={fullName(m, profile)} hue={m.hue} size={32} />
                  <T size={15} w={650} style={{ flex: 1 }}>
                    {shortName(m)}
                  </T>
                  <SmallAmount width={132} prefix={sym} value={payAmts[m.id] ?? ''} onChange={(v) => setPayAmts((p) => ({ ...p, [m.id]: v }))} />
                </View>
              ))}
              <Note kind={calc.payError ? 'neg' : 'pos'} icon={calc.payError ? 'error' : 'check_circle'}>
                {calc.payError ?? calc.payInfo}
              </Note>
            </>
          )}
        </Expandable>

        <View style={{ height: 1, backgroundColor: c.line, marginLeft: 48 }} />
        <Expandable
          icon="call_split"
          label="Dividido"
          value={{ equal: `Iguales · ${mem.filter((m) => included[m.id] !== false).length}`, pct: 'Por porcentaje', shares: 'Por partes', exact: 'Montos exactos' }[splitMode]}
          valueColor={tried && calc.splitError ? c.neg : undefined}
          open={open === 'split'}
          onToggle={() => toggle('split')}>
          <Segmented
            height={38}
            options={[
              ['equal', 'Iguales'],
              ['pct', '%'],
              ['shares', 'Partes'],
              ['exact', 'Montos'],
            ]}
            value={splitMode}
            onChange={changeSplit}
          />
          <View style={{ gap: 4 }}>
            {mem.map((m) => {
              const on = included[m.id] !== false;
              const sh = shares[m.id] ?? 1;
              const shareText =
                calc.amount && (splitMode !== 'equal' || on) ? money(calc.preview[m.id] ?? 0, cur) : splitMode === 'equal' && !on ? 'No participa' : '';
              const dim = splitMode === 'equal' && !on ? 0.45 : 1;
              return (
                <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}>
                  {splitMode === 'equal' && (
                    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Incluir a ${shortName(m)}`} onPress={() => setIncluded((x) => ({ ...x, [m.id]: !on }))} style={{ width: 44, height: 44, marginLeft: -8, marginRight: -6, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={on ? 'check_circle' : 'radio_button_unchecked'} size={26} color={on ? c.brand : c.ink2} />
                    </Pressable>
                  )}
                  <View style={{ opacity: dim }}>
                    <Avatar name={fullName(m, profile)} hue={m.hue} size={32} />
                  </View>
                  <T size={15} w={650} numberOfLines={1} style={{ flex: 1, opacity: dim }}>
                    {shortName(m)}
                    {m.guest ? ' · sin cuenta' : ''}
                  </T>
                  {splitMode === 'equal' && (
                    <T size={15} color={c.ink2}>
                      {shareText}
                    </T>
                  )}
                  {splitMode === 'pct' && <SmallAmount suffix="%" value={pct[m.id] ?? ''} onChange={(v) => setPct((p) => ({ ...p, [m.id]: v }))} />}
                  {splitMode === 'exact' && <SmallAmount prefix={sym} value={exact[m.id] ?? ''} onChange={(v) => setExact((p) => ({ ...p, [m.id]: v }))} />}
                  {splitMode === 'shares' && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <T size={13} color={c.ink2} style={{ marginRight: 4 }}>
                        {shareText}
                      </T>
                      <IconBtn icon="remove" label="Menos" bg={c.surface2} onPress={() => setShares((s) => ({ ...s, [m.id]: Math.max(0, sh - 1) }))} />
                      <T size={17} w={700} style={{ width: 22, textAlign: 'center' }}>
                        {sh}
                      </T>
                      <IconBtn icon="add" label="Más" bg={c.surface2} onPress={() => setShares((s) => ({ ...s, [m.id]: sh + 1 }))} />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
          <Note kind={calc.splitError ? 'neg' : 'pos'} icon={calc.splitError ? 'error' : 'check_circle'}>
            {calc.splitError ?? calc.splitInfo}
          </Note>
        </Expandable>

        <View style={{ height: 1, backgroundColor: c.line, marginLeft: 48 }} />
        <Expandable icon="sell" label="Categoría" value={category.label + (cat ? '' : ' · auto')} open={open === 'cat'} onToggle={() => toggle('cat')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CATEGORIES.map((x) => (
              <Chip key={x.id} on={x.id === category.id} onPress={() => setCat(x.id)}>
                <Icon name={x.icon} size={20} color={c.ink} />
                <T size={14} w={650}>
                  {x.label}
                </T>
              </Chip>
            ))}
          </View>
        </Expandable>

        <View style={{ height: 1, backgroundColor: c.line, marginLeft: 48 }} />
        <Expandable icon="calendar_today" label="Fecha" value={shortDay(day)} open={open === 'date'} onToggle={() => toggle('date')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {[0, -1, -2].map((d) => {
              const iso = addDays(today(), d);
              return (
                <Chip key={d} on={day === iso} onPress={() => setDay(iso)}>
                  <T size={14} w={650}>
                    {shortDay(iso)}
                  </T>
                </Chip>
              );
            })}
            <IconBtn icon="chevron_left" label="Un día antes" bg={c.surface2} onPress={() => setDay(addDays(day, -1))} />
            <IconBtn icon="chevron_right" label="Un día después" bg={c.surface2} onPress={() => day < today() && setDay(addDays(day, 1))} />
          </View>
        </Expandable>
      </View>
      {tried && calc.rateError && <FieldError>Falta el tipo de cambio. Escribilo a mano para seguir.</FieldError>}

      <Modal visible={fxOpen} transparent animationType="slide" onRequestClose={() => setFxOpen(false)}>
        <Pressable accessibilityLabel="Cerrar" onPress={() => setFxOpen(false)} style={{ flex: 1, backgroundColor: c.scrim }} />
        <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 8, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 16) + 4, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: 'center' }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T display w={700} size={22}>
              Tipo de cambio
            </T>
            <IconBtn icon="close" label="Cerrar" bg={c.surface2} onPress={() => setFxOpen(false)} />
          </View>
          <T display w={700} size={28}>
            {money(calc.amount, cur)} = {fx.rate ? money(calc.baseAmount, base) : `${CURRENCY_SYMBOL[base]} ?`}
          </T>
          <Note kind={fx.rate ? 'pos' : 'neg'} icon={fx.rate ? 'check_circle' : 'error'}>
            {!fx.rate
              ? 'No hay cotización para esta moneda. Escribí el valor a mano para seguir.'
              : ratesUpdatedLabel()
                ? `Cotización de dolarapi.com, actualizada ${ratesUpdatedLabel()}. Si pagaste a otro valor, escribilo a mano.`
                : 'Valor de referencia (sin conexión a la base). Si pagaste a otro valor, escribilo a mano.'}
          </Note>
          <View style={{ gap: 8 }}>
            {opts.map((o) => {
              const sel = fxKind === o.id || (fxKind !== 'manual' && !opts.some((x) => x.id === fxKind) && o === opts[0]);
              return (
                <Pressable
                  key={o.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: sel }}
                  onPress={() => setFxKind(o.id)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1.5, borderColor: sel ? c.brand : c.line, backgroundColor: c.surface }}>
                  <Icon name={sel ? 'radio_button_checked' : 'radio_button_unchecked'} size={24} color={sel ? c.brand : c.ink2} />
                  <View style={{ flex: 1 }}>
                    <T size={16} w={650}>
                      {o.label}
                    </T>
                    <T size={13} w={600} color={c.ink2}>
                      {ratesUpdatedLabel() ? `Venta · ${ratesUpdatedLabel()}` : 'Valor de referencia'}
                    </T>
                  </View>
                  <T display w={700} size={20}>
                    {o.value ? money(Math.round(o.value * 100), 'ARS') : '—'}
                  </T>
                </Pressable>
              );
            })}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingVertical: 8, paddingRight: 8, paddingLeft: 14, borderRadius: 16, borderWidth: 1.5, borderColor: fxKind === 'manual' ? c.brand : c.line, backgroundColor: c.surface }}>
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: fxKind === 'manual' }} onPress={() => setFxKind('manual')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                <Icon name={fxKind === 'manual' ? 'radio_button_checked' : 'radio_button_unchecked'} size={24} color={fxKind === 'manual' ? c.brand : c.ink2} />
                <View style={{ flex: 1 }}>
                  <T size={16} w={650}>
                    Valor a mano
                  </T>
                  <T size={13} color={c.ink2}>
                    1 {CURRENCY_SYMBOL[cur]} en {CURRENCY_SYMBOL[base]}
                  </T>
                </View>
              </Pressable>
              <View
                onTouchStart={() => setFxKind('manual')}>
                <SmallAmount
                  width={120}
                  prefix={CURRENCY_SYMBOL[base]}
                  value={manualRate}
                  onChange={(v) => {
                    setManualRate(v);
                    setFxKind('manual');
                  }}
                />
              </View>
            </View>
          </View>
          <Btn label="Usar este valor" onPress={() => setFxOpen(false)} />
        </View>
      </Modal>
    </Screen>
  );
}
