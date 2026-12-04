// src/components/dashboard/seguimiento/AsistenciasGuardadas.tsx
'use client'
import { useState, useMemo, type ReactNode } from 'react'
import type { FilaAsistencia } from '@/lib/asistencias'

type AlumnoLista = { id: string; nombre_completo: string; matricula: string | null }

type Sesion = {
  fecha: string
  filas: FilaAsistencia[]
  presentes: number
  faltas: number
  justificadas: number
  retardos: number
  tomada: string | null    // primer created_at de ese día
  editada: string | null   // último updated_at, solo si se editó otro día distinto al de la clase
}

const POR_PAGINA = 10

const ESTADOS: Record<string, { label: string; corto: string; color: string; bg: string; border: string }> = {
  presente:    { label: 'Presente',    corto: 'P', color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0' },
  falta:       { label: 'Falta',       corto: 'A', color: '#dc2626', bg: '#fef2f2', border: '#fecaca' },
  justificada: { label: 'Justificada', corto: 'J', color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
  retardo:     { label: 'Retardo',     corto: 'R', color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' },
}

// Fecha local (yyyy-mm-dd): el docente guarda con fecha local, no UTC
function hoyISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function fechaLegible(iso: string): string {
  const [y, m, d] = iso.split('-')
  return new Date(Number(y), Number(m) - 1, Number(d)).toLocaleDateString('es-MX', {
    weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
  })
}

function fechaHora(ts: string): string {
  const d = new Date(ts)
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' · ' + d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
}

// ── Detalle de un día: estado de cada alumno ─────────────────────────────────
function DetalleSesion({ sesion, alumnos }: { sesion: Sesion; alumnos: AlumnoLista[] }) {
  const porAlumno = useMemo(
    () => new Map(sesion.filas.map(f => [f.estudiante_id, f.estado])),
    [sesion]
  )
  const sinRegistro = alumnos.filter(a => !porAlumno.has(a.id)).length

  return (
    <div style={{ background: '#f8fafc', borderTop: '1px solid #f1f5f9', padding: '0.5rem 1.25rem 0.875rem' }}>
      <div style={{ maxHeight: 320, overflowY: 'auto' }}>
        {alumnos.map((al, i) => {
          const estado = porAlumno.get(al.id)
          const cfg = estado ? ESTADOS[estado] : undefined
          return (
            <div key={al.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.4rem 0', borderBottom: i < alumnos.length - 1 ? '1px solid #eef1f6' : 'none' }}>
              <span style={{ width: 22, fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', textAlign: 'center', flexShrink: 0 }}>{i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: '0.78rem', fontWeight: 600, color: '#1e3a5f', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{al.nombre_completo}</p>
                <p style={{ fontSize: '0.65rem', color: '#94a3b8', margin: 0 }}>{al.matricula ?? '—'}</p>
              </div>
              {cfg ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.68rem', fontWeight: 700, padding: '2px 10px', borderRadius: 9999, color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}`, flexShrink: 0 }}>
                  <span style={{ fontWeight: 800 }}>{cfg.corto}</span>{cfg.label}
                </span>
              ) : (
                <span style={{ fontSize: '0.68rem', fontWeight: 600, padding: '2px 10px', borderRadius: 9999, color: '#94a3b8', background: 'white', border: '1px solid #e2e8f0', flexShrink: 0 }}>
                  Sin registro
                </span>
              )}
            </div>
          )
        })}
      </div>
      {sinRegistro > 0 && (
        <p style={{ fontSize: '0.68rem', color: '#94a3b8', margin: '0.5rem 0 0', fontStyle: 'italic' }}>
          {sinRegistro} {sinRegistro === 1 ? 'alumno sin registro' : 'alumnos sin registro'} ese día
        </p>
      )}
    </div>
  )
}

// ── Componente principal ─────────────────────────────────────────────────────
// Lista cada día en que el docente guardó asistencia (más reciente primero),
// con el resumen del día y, al abrirlo, el estado de cada alumno.
export default function AsistenciasGuardadas({ filas, alumnos, nombreAsignatura, acciones }: {
  filas: FilaAsistencia[]
  alumnos: AlumnoLista[]
  nombreAsignatura: string
  acciones?: ReactNode   // p. ej. el botón Actualizar de la página
}) {
  const [pagina, setPagina]   = useState(1)
  const [abierta, setAbierta] = useState<string | null>(null)
  const hoy = hoyISO()

  const sesiones = useMemo<Sesion[]>(() => {
    const porFecha = new Map<string, FilaAsistencia[]>()
    for (const f of filas) {
      const lista = porFecha.get(f.fecha)
      if (lista) lista.push(f)
      else porFecha.set(f.fecha, [f])
    }
    return [...porFecha.entries()]
      .map(([fecha, fs]) => {
        let presentes = 0, faltas = 0, justificadas = 0, retardos = 0
        let tomada: string | null = null
        let editada: string | null = null
        for (const r of fs) {
          if (r.estado === 'presente') presentes++
          else if (r.estado === 'falta') faltas++
          else if (r.estado === 'justificada') justificadas++
          else if (r.estado === 'retardo') retardos++
          if (r.created_at && (!tomada || r.created_at < tomada)) tomada = r.created_at
          if (r.updated_at && (!editada || r.updated_at > editada)) editada = r.updated_at
        }
        const fueEditada = !!editada && new Date(editada).toDateString() !== new Date(fecha + 'T12:00:00').toDateString()
        return { fecha, filas: fs, presentes, faltas, justificadas, retardos, tomada, editada: fueEditada ? editada : null }
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
  }, [filas])

  const totalPaginas = Math.max(1, Math.ceil(sesiones.length / POR_PAGINA))
  const paginaActual = Math.min(pagina, totalPaginas)
  const visibles     = sesiones.slice((paginaActual - 1) * POR_PAGINA, paginaActual * POR_PAGINA)

  const chips = (s: Sesion) => [
    { k: 'presente',    n: s.presentes },
    { k: 'falta',       n: s.faltas },
    { k: 'justificada', n: s.justificadas },
    { k: 'retardo',     n: s.retardos },
  ].filter(c => c.n > 0)

  return (
    <div style={{ background: 'white', borderRadius: '1rem', overflow: 'hidden', border: '1px solid #f1f5f9' }}>
      {/* Encabezado */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', padding: '0.875rem 1.25rem', borderBottom: '1px solid #f1f5f9' }}>
        <div>
          <p style={{ fontSize: '0.875rem', fontWeight: 700, color: '#1e3a5f', margin: 0 }}>Asistencias guardadas</p>
          <p style={{ fontSize: '0.72rem', color: '#94a3b8', margin: '0.2rem 0 0' }}>
            {sesiones.length > 0
              ? `${sesiones.length} ${sesiones.length === 1 ? 'sesión registrada' : 'sesiones registradas'} · ${nombreAsignatura}`
              : 'Sin registros aún'}
          </p>
        </div>
        {acciones}
      </div>

      {/* Lista de días */}
      {sesiones.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', padding: '3rem 1.5rem' }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: '#f4f4f8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: '1.25rem', lineHeight: 1 }}>📅</span>
          </div>
          <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>El docente aún no ha guardado asistencias en esta asignatura</p>
        </div>
      ) : (
        <div>
          {visibles.map(s => {
            const esHoy = s.fecha === hoy
            const esAbierta = abierta === s.fecha
            return (
              <div key={s.fecha} style={{ borderBottom: '1px solid #f7f7fb' }}>
                <button
                  onClick={() => setAbierta(esAbierta ? null : s.fecha)}
                  aria-expanded={esAbierta}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', padding: '0.75rem 1.25rem', background: esAbierta ? '#f8fafc' : 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left', transition: 'background 0.12s' }}
                  onMouseEnter={e => { if (!esAbierta) e.currentTarget.style.background = '#fafafa' }}
                  onMouseLeave={e => { if (!esAbierta) e.currentTarget.style.background = 'transparent' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                    <span style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: esHoy ? '#eff6ff' : '#f4f4f8', border: esHoy ? '1px solid #bfdbfe' : '1px solid #ebebf0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontSize: '0.9rem', lineHeight: 1 }}>📅</span>
                    </span>
                    <span style={{ display: 'block', minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: esHoy ? '#2563eb' : '#1e3a5f', textTransform: 'capitalize' }}>
                        {fechaLegible(s.fecha)}
                        {esHoy && <span style={{ marginLeft: 6, fontSize: '0.65rem', fontWeight: 700, color: '#2563eb', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 9999, padding: '1px 7px' }}>Hoy</span>}
                      </span>
                      <span style={{ display: 'block', fontSize: '0.65rem', color: '#94a3b8', marginTop: 2 }}>
                        {s.tomada ? `Toma: ${fechaHora(s.tomada)}` : 'Registrada'}
                        {s.editada && <span style={{ color: '#d97706', fontWeight: 500 }}> · ✏️ Editado: {fechaHora(s.editada)}</span>}
                      </span>
                    </span>
                  </span>

                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexWrap: 'wrap' }}>
                    {chips(s).map(c => {
                      const cfg = ESTADOS[c.k]
                      return (
                        <span key={c.k} title={cfg.label}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.68rem', fontWeight: 700, padding: '2px 8px', borderRadius: 9999, color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}` }}>
                          {cfg.corto} {c.n}
                        </span>
                      )
                    })}
                    <svg width="13" height="13" fill="none" stroke="#94a3b8" strokeWidth="2.5" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round"
                      style={{ marginLeft: 4, transform: esAbierta ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s', flexShrink: 0 }}>
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </span>
                </button>
                {esAbierta && <DetalleSesion sesion={s} alumnos={alumnos} />}
              </div>
            )
          })}
        </div>
      )}

      {/* Paginación */}
      {totalPaginas > 1 && (
        <div style={{ padding: '0.75rem 1.25rem', borderTop: '1px solid #f4f4f8', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.375rem', flexWrap: 'wrap' }}>
          <button onClick={() => setPagina(Math.max(1, paginaActual - 1))} disabled={paginaActual === 1}
            style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #e5e5ea', background: 'white', cursor: paginaActual === 1 ? 'not-allowed' : 'pointer', opacity: paginaActual === 1 ? 0.4 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="12" height="12" fill="none" stroke="#3a3a3c" strokeWidth="2.5" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          {Array.from({ length: totalPaginas }, (_, i) => i + 1).map(p => (
            <button key={p} onClick={() => setPagina(p)}
              style={{ width: 28, height: 28, borderRadius: 8, border: p === paginaActual ? 'none' : '1px solid #e5e5ea', background: p === paginaActual ? '#1c1c1e' : 'white', color: p === paginaActual ? 'white' : '#3a3a3c', fontSize: '0.72rem', fontWeight: p === paginaActual ? 700 : 500, cursor: 'pointer' }}>
              {p}
            </button>
          ))}
          <button onClick={() => setPagina(Math.min(totalPaginas, paginaActual + 1))} disabled={paginaActual === totalPaginas}
            style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #e5e5ea', background: 'white', cursor: paginaActual === totalPaginas ? 'not-allowed' : 'pointer', opacity: paginaActual === totalPaginas ? 0.4 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="12" height="12" fill="none" stroke="#3a3a3c" strokeWidth="2.5" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
          </button>
        </div>
      )}

      {/* Línea de diagnóstico: cuántos registros leyó realmente la página */}
      <div style={{ padding: '0.5rem 1.25rem', borderTop: '1px solid #f1f5f9', background: '#fafafa' }}>
        <p style={{ fontSize: '0.65rem', color: '#94a3b8', margin: 0 }}>
          {filas.length} {filas.length === 1 ? 'registro leído' : 'registros leídos'} · {sesiones.length} {sesiones.length === 1 ? 'día' : 'días'}
          {sesiones.length > 0 && ` · último: ${fechaLegible(sesiones[0].fecha)}`}
        </p>
      </div>
    </div>
  )
}