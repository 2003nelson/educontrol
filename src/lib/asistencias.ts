// src/lib/asistencias.ts
import type { createClient } from '@/lib/supabase/client'

type Cliente = ReturnType<typeof createClient>

export type FilaAsistencia = {
  estudiante_id: string
  estado: string
  fecha: string
  updated_at: string | null
  created_at: string | null
}

// PostgREST devuelve como máximo 1000 filas por petición.
// Sin paginar, cuando un grupo acumula más de 1000 registros (ej. 20 alumnos × 50 días)
// Supabase corta el resultado EN SILENCIO y, al no haber ORDER BY, se pierden las filas más nuevas:
// el docente guarda bien, pero el director nunca las recibe.
const PAGE_SIZE = 1000

export async function fetchAsistencias(
  supabase: Cliente,
  filtros: { grupoId: string; asignaturaId: string; docenteId: string }
): Promise<FilaAsistencia[]> {
  const filas: FilaAsistencia[] = []
  let desde = 0
  let total = Number.POSITIVE_INFINITY

  while (desde < total) {
    const { data, error, count } = await supabase
      .from('asistencias')
      .select(
        'estudiante_id, estado, fecha, updated_at, created_at',
        desde === 0 ? { count: 'exact' as const } : undefined
      )
      .eq('grupo_id', filtros.grupoId)
      .eq('asignatura_id', filtros.asignaturaId)
      .eq('docente_id', filtros.docenteId)
      // Orden determinista: sin él la paginación puede repetir u omitir filas
      .order('fecha', { ascending: true })
      .order('estudiante_id', { ascending: true })
      .range(desde, desde + PAGE_SIZE - 1)

    if (error) throw new Error(error.message)
    if (count !== null && count !== undefined) total = count

    const lote = (data ?? []) as unknown as FilaAsistencia[]
    if (lote.length === 0) break
    filas.push(...lote)
    desde += lote.length
  }

  return filas
}