// Prueba la conversión de las respuestas de dolarapi.com (formato real, diciembre de 2026).
import { toRows } from '../functions/fetch-rates/rates.ts';
import { reporter } from './setup.mjs';

const { check } = reporter();
const t = '2026-12-14T11:05:00.000Z';
const dolares = [
  { moneda: 'USD', casa: 'oficial', nombre: 'Oficial', compra: 1605, venta: 1655, fechaActualizacion: t },
  { moneda: 'USD', casa: 'blue', nombre: 'Blue', compra: 1660, venta: 1680, fechaActualizacion: t },
  { moneda: 'USD', casa: 'tarjeta', nombre: 'Tarjeta', compra: 2086.5, venta: 2151.5, fechaActualizacion: t },
];
const brl = { moneda: 'BRL', casa: 'oficial', nombre: 'Real Brasileño', compra: 282.4162, venta: 282.5614, fechaActualizacion: t };
const clp = { moneda: 'CLP', casa: 'oficial', nombre: 'Peso Chileno', compra: 1.5803, venta: 1.5804, fechaActualizacion: t };

const rows = toRows(dolares, brl, clp);
const by = Object.fromEntries(rows.map((r) => [`${r.currency}/${r.kind}`, r.rate]));
check(rows.length === 4, 'cuatro cotizaciones: oficial, blue, BRL y CLP', JSON.stringify(rows));
check(by['USD/blue'] === 1680 && by['USD/oficial'] === 1655, 'usa el precio de venta del dólar');
check(by['BRL/ref'] === 282.5614 && by['CLP/ref'] === 1.5804, 'real y peso chileno como "ref"');
check(toRows([{ ...dolares[1], venta: null }], null, null).length === 0, 'ignora valores vacíos');
check(toRows([], null, null).length === 0, 'sin respuesta, sin filas');
