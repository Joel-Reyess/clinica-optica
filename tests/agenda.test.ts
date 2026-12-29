import { describe, expect, it } from 'vitest'
import { aMinutos, horasLibres, horasTeoricas, sumarDias } from '../server/utils/agenda'
import type { AjustesAgenda, DiaSemana } from '../server/utils/agenda'

const dia = (n: number, extra: Partial<DiaSemana> = {}): DiaSemana => ({
  dia: n, activo: true, apertura: '09:00', cierre: '12:00', pausaInicio: null, pausaFin: null, ...extra
})
const semana = [0, 1, 2, 3, 4, 5, 6].map(n => dia(n, { activo: n !== 0 })) // domingo cerrado
const ajustes: AjustesAgenda = { duracionMin: 30, cupo: 1, anticipacionHoras: 4, diasAdelante: 45 }

// 2030-01-07 es lunes, 2030-01-06 es domingo
const LUNES = '2030-01-07'
const DOMINGO = '2030-01-06'
const ctx = (ocupadas: Array<[string, number]> = [], cerrados: string[] = []) => ({
  cerrados: new Set(cerrados),
  ocupadas: new Map(ocupadas)
})
const lejos = { fecha: '2029-01-01', minutos: 0 }

describe('utilidades de fecha', () => {
  it('convierte HH:MM a minutos', () => {
    expect(aMinutos('09:30')).toBe(570)
    expect(aMinutos('00:00')).toBe(0)
  })

  it('suma días cruzando mes y año', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28')
  })
})

describe('horas del día', () => {
  it('genera los espacios según apertura, cierre y duración', () => {
    expect(horasTeoricas(LUNES, semana, ajustes, new Set())).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00', '11:30'])
  })

  it('no ofrece horas los días que no se atiende', () => {
    expect(horasTeoricas(DOMINGO, semana, ajustes, new Set())).toEqual([])
  })

  it('no ofrece horas en días cerrados', () => {
    expect(horasTeoricas(LUNES, semana, ajustes, new Set([LUNES]))).toEqual([])
  })

  it('salta la pausa', () => {
    const s = semana.map(d => (d.dia === 1 ? { ...d, pausaInicio: '10:00', pausaFin: '11:00' } : d))
    expect(horasTeoricas(LUNES, s, ajustes, new Set())).toEqual(['09:00', '09:30', '11:00', '11:30'])
  })

  it('no deja una cita que termine después del cierre', () => {
    const horas = horasTeoricas(LUNES, semana, { ...ajustes, duracionMin: 45 }, new Set())
    // 09:00, 09:45, 10:30, 11:15 (termina justo a las 12:00); 12:00 ya no cabe
    expect(horas).toEqual(['09:00', '09:45', '10:30', '11:15'])
  })
})

describe('horas libres', () => {
  it('quita las horas con el cupo lleno', () => {
    const libres = horasLibres(LUNES, semana, ajustes, ctx([[`${LUNES} 09:00`, 1]]), lejos)
    expect(libres).not.toContain('09:00')
    expect(libres).toContain('09:30')
  })

  it('con cupo 2 una hora con 1 cita sigue libre y con 2 ya no', () => {
    const a = { ...ajustes, cupo: 2 }
    expect(horasLibres(LUNES, semana, a, ctx([[`${LUNES} 09:00`, 1]]), lejos)).toContain('09:00')
    expect(horasLibres(LUNES, semana, a, ctx([[`${LUNES} 09:00`, 2]]), lejos)).not.toContain('09:00')
  })

  it('respeta la anticipación mínima el mismo día', () => {
    // son las 08:00 y se piden 4 h de anticipación: la primera hora libre es 12:00 (fuera del horario)
    expect(horasLibres(LUNES, semana, ajustes, ctx(), { fecha: LUNES, minutos: 8 * 60 })).toEqual([])
    // son las 06:00: se puede desde las 10:00
    expect(horasLibres(LUNES, semana, ajustes, ctx(), { fecha: LUNES, minutos: 6 * 60 })[0]).toBe('10:00')
  })

  it('no ofrece días que ya pasaron', () => {
    expect(horasLibres(LUNES, semana, ajustes, ctx(), { fecha: '2030-01-08', minutos: 0 })).toEqual([])
  })
})
