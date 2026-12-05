import { useState, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'

// ─── Tipos exportados ─────────────────────────────────────────────────────────
export type EstudianteResultado = {
  id: string
  nombre_completo: string
  matricula: string
  grupo_id: string
  grupo_label: string
  grado: number
  numero: string
}

export type Calificacion = {
  asignatura_id: string
  asignatura_nombre: string
  parcial_1: number | null
  parcial_2: number | null
  parcial_3: number | null
  final: number | null
  promedio_asignatura: number | null
}

export type ParcialAcademicoKey = 'parcial_1' | 'parcial_2' | 'parcial_3' | 'final'

export type AsistenciaPorParcial = Record<ParcialAcademicoKey, number | null>

export type DiaAsistenciaDetalle = {
  id: string
  fecha: string
  estado: string
  asignatura_id: string | null
  asignatura_nombre: string
}

export type DiasAsistenciaPorParcial = Record<ParcialAcademicoKey, DiaAsistenciaDetalle[]>

export type AlumnoDetalle = EstudianteResultado & {
  calificaciones: Calificacion[]
  promedioGeneral: number | null
  asistenciaPct: number | null
  asistenciaPorParcial: AsistenciaPorParcial
  diasAsistenciaPorParcial: DiasAsistenciaPorParcial
}

// ─── Configuración y seguridad ────────────────────────────────────────────────
const DEBOUNCE_MS    = 300
const MIN_CHARS      = 2
const MAX_RESULTADOS = 8
const MAX_CONSULTAS  = 30
const VENTANA_MS     = 60_000

function sanitizar(valor: string): string {
  return valor
    .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

function normalizarParcial(raw: unknown): ParcialAcademicoKey | null {
  const v = String(raw ?? '').trim().toLowerCase()
  if (!v) return null
  if (['1', 'p1', 'parcial_1', 'parcial 1', '1er parcial', 'primer parcial'].includes(v)) return 'parcial_1'
  if (['2', 'p2', 'parcial_2', 'parcial 2', '2do parcial', 'segundo parcial', '2do'].includes(v)) return 'parcial_2'
  if (['3', 'p3', 'parcial_3', 'parcial 3', '3er parcial', 'tercer parcial'].includes(v)) return 'parcial_3'
  if (['f', 'final', 'parcial_final', 'parcial final', 'pf'].includes(v)) return 'final'
  return null
}

function esAsistenciaAsistida(estadoRaw: unknown): boolean {
  const e = String(estadoRaw ?? '').trim().toLowerCase()
  return e === 'p' || e === 'presente' || e === 'r' || e === 'retardo' || e === 'j' || e === 'justificada'
}

function redondear1(n: number): number {
  return Math.round(n * 10) / 10
}

function calcularPorcentaje(filas: { estado?: unknown }[]): number | null {
  if (!filas.length) return null
  const asistidas = filas.filter(a => esAsistenciaAsistida(a.estado)).length
  return Math.round((asistidas / filas.length) * 100)
}

function vacioDiasParcial(): DiasAsistenciaPorParcial {
  return {
    parcial_1: [],
    parcial_2: [],
    parcial_3: [],
    final: [],
  }
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useAlumnoSearch() {
  const supabase = createClient()

  const [query, setQuery]                     = useState('')
  const [sugerencias, setSugerencias]         = useState<EstudianteResultado[]>([])
  const [cargando, setCargando]               = useState(false)
  const [dropdownAbierto, setDropdownAbierto] = useState(false)
  const [alumnoSelec, setAlumnoSelec]         = useState<AlumnoDetalle | null>(null)
  const [cargandoDetalle, setCargandoDetalle] = useState(false)

  const consultas   = useRef<number[]>([])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reqIdRef    = useRef(0)

  function puedeConsultar(): boolean {
    const ahora = Date.now()
    consultas.current = consultas.current.filter(t => ahora - t < VENTANA_MS)
    if (consultas.current.length >= MAX_CONSULTAS) return false
    consultas.current.push(ahora)
    return true
  }

  const buscar = useCallback(async (valor: string) => {
    const limpio = sanitizar(valor)
    const reqId = ++reqIdRef.current

    if (limpio.length < MIN_CHARS) {
      setSugerencias([])
      setDropdownAbierto(false)
      setCargando(false)
      return
    }

    if (!puedeConsultar()) {
      setSugerencias([])
      setDropdownAbierto(false)
      setCargando(false)
      console.warn('Rate limit alcanzado en búsqueda de alumnos')
      return
    }

    setCargando(true)

    try {
      const { data: estudiantes, error } = await supabase
        .from('estudiantes')
        .select(`
          id,
          nombre_completo,
          matricula,
          grupo_id,
          grupo:grupos!grupo_id(grado, numero)
        `)
        .eq('activo', true)
        .or(`nombre_completo.ilike.%${limpio}%,matricula.ilike.%${limpio}%`)
        .order('nombre_completo', { ascending: true })
        .limit(MAX_RESULTADOS)

      if (reqId !== reqIdRef.current) return
      if (error) throw error

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const resultados: EstudianteResultado[] = ((estudiantes ?? []) as any[]).map((e) => {
        const grupoObj = Array.isArray(e.grupo) ? e.grupo[0] : e.grupo
        const grado    = Number(grupoObj?.grado ?? 0)
        const numero   = String(grupoObj?.numero ?? '')
        return {
          id:              e.id,
          nombre_completo: e.nombre_completo ?? 'Sin nombre',
          matricula:       e.matricula ?? 'S/M',
          grupo_id:        e.grupo_id,
          grupo_label:     numero || grado ? `Grupo ${numero} · ${grado}° Sem` : 'Sin grupo',
          grado,
          numero,
        }
      })

      setSugerencias(resultados)
      setDropdownAbierto(true)
    } catch (err) {
      if (reqId !== reqIdRef.current) return
      console.error('Error buscando alumnos:', err)
      setSugerencias([])
      setDropdownAbierto(true)
    } finally {
      if (reqId === reqIdRef.current) setCargando(false)
    }
  }, [supabase])

  function handleInput(valor: string) {
    const limpio = sanitizar(valor).toUpperCase()
    setQuery(limpio)

    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (limpio.length < MIN_CHARS) {
      reqIdRef.current++
      setSugerencias([])
      setDropdownAbierto(false)
      setCargando(false)
      return
    }

    setCargando(true)
    debounceRef.current = setTimeout(() => buscar(limpio), DEBOUNCE_MS)
  }

  async function seleccionarAlumno(est: EstudianteResultado) {
    setQuery('')
    setSugerencias([])
    setDropdownAbierto(false)
    setCargandoDetalle(true)

    try {
      // 1) Calificaciones del alumno
      const { data: cals, error: calError } = await supabase
        .from('calificaciones')
        .select('*')
        .eq('estudiante_id', est.id)

      if (calError) {
        console.warn('Error consultando calificaciones:', calError)
      }

      // 2) Asistencias del alumno (incluye fecha y asignatura para desglosar días por parcial)
      const { data: asis, error: asisError } = await supabase
        .from('asistencias')
        .select('id, fecha, estado, parcial, asignatura_id')
        .eq('estudiante_id', est.id)
        .order('fecha', { ascending: false })

      if (asisError) {
        console.warn('Error consultando asistencias:', asisError)
      }

      const filasCal = Array.isArray(cals) ? cals : []
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const filasAsis = ((asis ?? []) as any[])

      const asigIds = Array.from(
        new Set([
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ...filasCal.map((r: any) => r.asignatura_id).filter(Boolean),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ...filasAsis.map((r: any) => r.asignatura_id).filter(Boolean),
        ])
      )

      const nombresAsignaturas: Record<string, string> = {}
      if (asigIds.length > 0) {
        const { data: asigs } = await supabase
          .from('asignaturas')
          .select('id, nombre')
          .in('id', asigIds)

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        for (const a of ((asigs ?? []) as any[])) {
          if (a?.id) nombresAsignaturas[a.id] = a.nombre ?? 'Asignatura'
        }
      }

      const mapaAsig: Record<string, Calificacion> = {}

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const c of (filasCal as any[])) {
        const aid = c.asignatura_id
        if (!aid) continue

        if (!mapaAsig[aid]) {
          mapaAsig[aid] = {
            asignatura_id:       aid,
            asignatura_nombre:   nombresAsignaturas[aid] ?? c.asignatura_nombre ?? 'Asignatura',
            parcial_1:           null,
            parcial_2:           null,
            parcial_3:           null,
            final:               null,
            promedio_asignatura: null,
          }
        }

        const rawNota = c.calificacion ?? c.nota ?? c.valor ?? null
        const numNota = rawNota !== null && rawNota !== undefined && !Number.isNaN(Number(rawNota))
          ? Number(rawNota)
          : null

        const claveParcial = normalizarParcial(c.periodo ?? c.parcial)
        if (claveParcial && numNota !== null) {
          mapaAsig[aid][claveParcial] = numNota
        }

        if (typeof c.parcial_1 === 'number') mapaAsig[aid].parcial_1 = c.parcial_1
        if (typeof c.parcial_2 === 'number') mapaAsig[aid].parcial_2 = c.parcial_2
        if (typeof c.parcial_3 === 'number') mapaAsig[aid].parcial_3 = c.parcial_3
        if (typeof c.final === 'number')     mapaAsig[aid].final     = c.final
      }

      const calificaciones: Calificacion[] = Object.values(mapaAsig)
        .map(a => {
          const vals = [a.parcial_1, a.parcial_2, a.parcial_3, a.final].filter((v): v is number => v !== null)
          const prom = vals.length > 0 ? redondear1(vals.reduce((s, v) => s + v, 0) / vals.length) : null
          return { ...a, promedio_asignatura: prom }
        })
        .sort((a, b) => a.asignatura_nombre.localeCompare(b.asignatura_nombre, 'es'))

      const promsValidos = calificaciones
        .map(c => c.promedio_asignatura)
        .filter((v): v is number => v !== null)

      const promedioGeneral = promsValidos.length > 0
        ? redondear1(promsValidos.reduce((s, v) => s + v, 0) / promsValidos.length)
        : null

      const asistenciaPct = calcularPorcentaje(filasAsis)

      const gruposParcialAsis: Record<ParcialAcademicoKey, { estado?: unknown }[]> = {
        parcial_1: [],
        parcial_2: [],
        parcial_3: [],
        final: [],
      }

      const diasAsistenciaPorParcial = vacioDiasParcial()

      for (const fila of filasAsis) {
        const pKey = normalizarParcial(fila.parcial) ?? 'parcial_1'
        gruposParcialAsis[pKey].push(fila)

        const aid = fila.asignatura_id ?? null
        diasAsistenciaPorParcial[pKey].push({
          id: String(fila.id ?? `${pKey}-${fila.fecha ?? ''}-${aid ?? ''}`),
          fecha: String(fila.fecha ?? '').slice(0, 10),
          estado: String(fila.estado ?? 'presente'),
          asignatura_id: aid,
          asignatura_nombre: aid ? (nombresAsignaturas[aid] ?? 'Asignatura') : 'General',
        })
      }

      const asistenciaPorParcial: AsistenciaPorParcial = {
        parcial_1: calcularPorcentaje(gruposParcialAsis.parcial_1),
        parcial_2: calcularPorcentaje(gruposParcialAsis.parcial_2),
        parcial_3: calcularPorcentaje(gruposParcialAsis.parcial_3),
        final:     calcularPorcentaje(gruposParcialAsis.final),
      }

      setAlumnoSelec({
        ...est,
        calificaciones,
        promedioGeneral,
        asistenciaPct,
        asistenciaPorParcial,
        diasAsistenciaPorParcial,
      })
    } catch (err) {
      console.error('Error cargando detalle:', err)
      setAlumnoSelec({
        ...est,
        calificaciones: [],
        promedioGeneral: null,
        asistenciaPct: null,
        asistenciaPorParcial: {
          parcial_1: null,
          parcial_2: null,
          parcial_3: null,
          final: null,
        },
        diasAsistenciaPorParcial: vacioDiasParcial(),
      })
    } finally {
      setCargandoDetalle(false)
    }
  }

  function cerrarDetalle() { setAlumnoSelec(null) }
  function cerrarDropdown() { setDropdownAbierto(false) }

  return {
    query,
    sugerencias,
    cargando,
    dropdownAbierto,
    alumnoSelec,
    cargandoDetalle,
    handleInput,
    seleccionarAlumno,
    cerrarDetalle,
    cerrarDropdown,
    limpiarQuery: () => { setQuery(''); setSugerencias([]); setDropdownAbierto(false) },
  }
}