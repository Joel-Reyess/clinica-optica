import { describe, expect, it } from 'vitest'
import { agendaSchema } from '../shared/schemas/agenda'
import { citaSchema, hoyMexico } from '../shared/schemas/cita'
import { nombrePersona, sinMarcado, telefono, trampa } from '../shared/schemas/comun'

const manana = () => {
  const d = new Date(`${hoyMexico()}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

const citaValida = {
  nombre: 'Ana Pérez',
  telefono: '9211234567',
  servicio: 'examen-vista',
  tipoPaciente: 'nuevo',
  fecha: manana(),
  hora: '10:00',
  esMenor: false,
  aceptaPrivacidad: true,
  sitioWeb: ''
}

describe('limpieza de texto (sinMarcado)', () => {
  it('quita etiquetas, signos < > y caracteres de control', () => {
    expect(sinMarcado('<script>alert(1)</script>Hola')).not.toMatch(/[<>]/)
    expect(sinMarcado('<b>negrita</b>')).toBe('negrita')
    expect(sinMarcado(`a${String.fromCharCode(0)}b${String.fromCharCode(7)}c`)).toBe('abc')
  })

  it('no altera texto normal con acentos y signos', () => {
    expect(sinMarcado('Revisión de la vista, ¿cuánto cuesta?')).toBe('Revisión de la vista, ¿cuánto cuesta?')
  })
})

describe('campos comunes', () => {
  it('el nombre acepta letras, acentos, apóstrofes y guiones', () => {
    expect(nombrePersona('x').safeParse('María-José D\'Ávila').success).toBe(true)
  })

  it('el nombre rechaza números y símbolos raros', () => {
    expect(nombrePersona('x').safeParse('Juan123').success).toBe(false)
    expect(nombrePersona('x').safeParse('Robert\'); DROP TABLE--').success).toBe(false)
  })

  it('el teléfono exige 10 dígitos', () => {
    expect(telefono.safeParse('921 123 4567').success).toBe(true)
    expect(telefono.safeParse('123').success).toBe(false)
    expect(telefono.safeParse('abcdefghij').success).toBe(false)
  })

  it('el campo trampa (honeypot) debe ir vacío', () => {
    expect(trampa.safeParse('').success).toBe(true)
    expect(trampa.safeParse('http://spam.example').success).toBe(false)
  })
})

describe('cita', () => {
  it('acepta una cita correcta', () => {
    expect(citaSchema.safeParse(citaValida).success).toBe(true)
  })

  it('rechaza fechas pasadas', () => {
    expect(citaSchema.safeParse({ ...citaValida, fecha: '2020-01-01' }).success).toBe(false)
  })

  it('rechaza horas con formato inválido', () => {
    expect(citaSchema.safeParse({ ...citaValida, hora: '25:99' }).success).toBe(false)
    expect(citaSchema.safeParse({ ...citaValida, hora: '10:00; DROP' }).success).toBe(false)
  })

  it('un menor de edad necesita nombre y teléfono del responsable', () => {
    expect(citaSchema.safeParse({ ...citaValida, esMenor: true }).success).toBe(false)
    expect(citaSchema.safeParse({
      ...citaValida,
      esMenor: true,
      responsableNombre: 'Laura Gómez',
      responsableTelefono: '9217654321'
    }).success).toBe(true)
  })

  it('exige aceptar el aviso de privacidad', () => {
    expect(citaSchema.safeParse({ ...citaValida, aceptaPrivacidad: false }).success).toBe(false)
  })

  it('ignora campos que no existen en el esquema', () => {
    const r = citaSchema.safeParse({ ...citaValida, rol: 'admin', estado: 'cerrada' })
    expect(r.success).toBe(true)
    if (r.success) expect(r.data).not.toHaveProperty('rol')
  })
})

describe('horario semanal (panel)', () => {
  const dia = (n: number) => ({ dia: n, activo: true, apertura: '09:00', cierre: '18:00', pausaInicio: '', pausaFin: '' })
  const base = { semana: [0, 1, 2, 3, 4, 5, 6].map(dia), duracionMin: 30, cupo: 1, anticipacionHoras: 4, diasAdelante: 45 }

  it('acepta un horario válido', () => {
    expect(agendaSchema.safeParse(base).success).toBe(true)
  })

  it('rechaza un cierre anterior a la apertura', () => {
    const malo = { ...base, semana: base.semana.map(d => (d.dia === 1 ? { ...d, cierre: '08:00' } : d)) }
    expect(agendaSchema.safeParse(malo).success).toBe(false)
  })

  it('rechaza una pausa fuera del horario', () => {
    const malo = { ...base, semana: base.semana.map(d => (d.dia === 2 ? { ...d, pausaInicio: '07:00', pausaFin: '08:00' } : d)) }
    expect(agendaSchema.safeParse(malo).success).toBe(false)
  })

  it('exige los 7 días', () => {
    expect(agendaSchema.safeParse({ ...base, semana: base.semana.slice(0, 6) }).success).toBe(false)
  })
})
