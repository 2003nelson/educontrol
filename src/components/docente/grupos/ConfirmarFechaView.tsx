// src/components/docente/grupos/ConfirmarFechaView.tsx
'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'

export interface AsignaturaItem { id: string; nombre: string }
export interface GrupoAgrupado  { id: string; numero: string; grado: number; asignaturas: AsignaturaItem[] }

export type ParcialKey = 'parcial_1' | 'parcial_2' | 'parcial_3' | 'final'

export interface OpcionParcial {
  key: ParcialKey
  titulo: string
  badge: string
}

export const OPCIONES_PARCIAL: OpcionParcial[] = [
  { key: 'parcial_1', titulo: '1er Parcial',   badge: 'P1' },
  { key: 'parcial_2', titulo: '2do Parcial',   badge: 'P2' },
  { key: 'parcial_3', titulo: '3er Parcial',   badge: 'P3' },
  { key: 'final',     titulo: 'Parcial Final', badge: 'PF' },
]

function normalizarParcial(valor: unknown): ParcialKey {
  const norm = String(valor ?? '').trim().toLowerCase()
  if (norm === '2' || norm === 'parcial_2' || norm === '2do' || norm === 'p2') return 'parcial_2'
  if (norm === '3' || norm === 'parcial_3' || norm === '3er' || norm === 'p3') return 'parcial_3'
  if (norm === 'final' || norm === '4' || norm === 'parcial_final' || norm === 'pf') return 'final'
  return 'parcial_1'
}

function formatearConteoSesiones(cantidad: number): string {
  return `${cantidad} ${cantidad === 1 ? 'sesión' : 'sesiones'}`
}

function SelectorParcialHistorial({
  parcialSelec,
  onSeleccionar,
  conteoPorParcial,
  loading,
}: {
  parcialSelec: ParcialKey | null
  onSeleccionar: (key: ParcialKey) => void
  conteoPorParcial: Record<ParcialKey, number>
  loading: boolean
}) {
  return (
    <div
      style={{
        flex: 1,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '1.25rem',
        gap: '1rem',
        animation: 'slideIn 0.25s ease',
      }}
    >
      <div style={{ textAlign: 'center', paddingTop: '0.25rem' }}>
        <p style={{ fontSize: '0.95rem', fontWeight: 700, color: '#1e3a5f', margin: 0 }}>
          Selecciona qué parcial deseas consultar
        </p>
        <p style={{ fontSize: '0.74rem', color: '#94a3b8', margin: '0.25rem 0 0' }}>
          {loading
            ? 'Cargando sesiones registradas...'
            : 'Elige el parcial en el que deseas revisar o registrar asistencias'}
        </p>
      </div>

      <div className="parcial-grid">
        {OPCIONES_PARCIAL.map(op => {
          const activa = parcialSelec === op.key
          const sesiones = conteoPorParcial[op.key] ?? 0
          return (
            <button
              key={op.key}
              type="button"
              onClick={() => onSeleccionar(op.key)}
              className="parcial-btn"
              style={{
                border: activa ? '1.5px solid #334155' : '1px solid #e2e8f0',
                background: activa ? '#f1f5f9' : '#fafbfd',
              }}
            >
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: activa ? '#1e293b' : '#334155',
                  color: '#f8fafc',
                  border: '1px solid #1e293b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                {op.badge}
              </div>
              <div style={{ textAlign: 'left', minWidth: 0, flex: 1 }}>
                <p style={{ fontSize: '0.84rem', fontWeight: 700, color: '#1e3a5f', margin: 0 }}>
                  {op.titulo}
                </p>
                <p
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 500,
                    color: '#64748b',
                    margin: '0.15rem 0 0',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {formatearConteoSesiones(sesiones)}
                </p>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function formatFechaISO() {
  const hoy = new Date()
  const y = hoy.getFullYear()
  const m = String(hoy.getMonth() + 1).padStart(2, '0')
  const d = String(hoy.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatFechaLegible(iso: string) {
  const [y, m, d] = iso.split('-')
  return new Date(Number(y), Number(m) - 1, Number(d)).toLocaleDateString('es-MX', {
    weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
  })
}

function formatFechaHora(ts: string) {
  const d = new Date(ts)
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' · ' + d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
}

const POR_PAGINA = 10

export default function ConfirmarFechaView({
  asignatura, grupo, onConfirmar, onBack, onEstadoHoy = () => {}, onEditarFecha,
  fechaEditadaExito, parcialInicial = null, onCambiarParcial,
}: {
  asignatura: AsignaturaItem
  grupo: GrupoAgrupado
  onConfirmar: (parcial?: ParcialKey) => void
  onBack: () => void
  onEstadoHoy?: (grupoId: string, asignaturaId: string, completada: boolean) => void
  onEditarFecha?: (fecha: string, parcial?: ParcialKey) => void
  fechaEditadaExito?: string | null
  parcialInicial?: ParcialKey | null
  onCambiarParcial?: (parcial: ParcialKey) => void
}) {
  const supabase = createClient()
  const [parcialSelec, setParcialSelec] = useState<ParcialKey | null>(parcialInicial)
  const [todasFilas, setTodasFilas]   = useState<{ fecha: string; updated_at: string | null; parcial: ParcialKey }[]>([])
  const [pagina, setPagina]           = useState(1)
  const [loadingHist, setLoadingHist] = useState(true)
  const [docenteId, setDocenteId]     = useState<string | null>(null)

  const hoy = formatFechaISO()
  const parcialInfo = OPCIONES_PARCIAL.find(p => p.key === parcialSelec) ?? null
  const parcialBloqueado = !parcialSelec

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      supabase.from('usuarios').select('id').eq('auth_id', user.id).single()
        .then(({ data: ud }) => { if (ud?.id) setDocenteId(ud.id) })
    })
  }, [supabase])

  const cargar = useCallback(async () => {
    if (!docenteId) return
    setLoadingHist(true)
    const { data: todas } = await supabase
      .from('asistencias')
      .select('fecha, updated_at, parcial')
      .eq('grupo_id', grupo.id)
      .eq('asignatura_id', asignatura.id)
      .eq('docente_id', docenteId)
      .order('fecha', { ascending: false })

    if (todas) {
      const mapaSesiones: Record<string, { fecha: string; updated_at: string | null; parcial: ParcialKey }> = {}
      todas.forEach(r => {
        const f = String(r.fecha ?? '').slice(0, 10)
        const p = normalizarParcial(r.parcial)
        const u = (r.updated_at as string | null) ?? null
        const clave = `${p}::${f}`
        if (!(clave in mapaSesiones)) {
          mapaSesiones[clave] = { fecha: f, updated_at: u, parcial: p }
        } else if (u && (!mapaSesiones[clave].updated_at || u > mapaSesiones[clave].updated_at!)) {
          mapaSesiones[clave].updated_at = u
        }
      })

      const lista = Object.values(mapaSesiones).sort((a, b) => b.fecha.localeCompare(a.fecha))
      setTodasFilas(lista)
      onEstadoHoy(grupo.id, asignatura.id, lista.some(item => item.fecha === hoy))
    }
    setLoadingHist(false)
  }, [docenteId, grupo.id, asignatura.id, supabase, onEstadoHoy, hoy])

  useEffect(() => {
    if (docenteId) cargar()
  }, [docenteId, cargar])

  const conteoPorParcial: Record<ParcialKey, number> = {
    parcial_1: todasFilas.filter(r => r.parcial === 'parcial_1').length,
    parcial_2: todasFilas.filter(r => r.parcial === 'parcial_2').length,
    parcial_3: todasFilas.filter(r => r.parcial === 'parcial_3').length,
    final:     todasFilas.filter(r => r.parcial === 'final').length,
  }

  const sesionesDelParcial = parcialSelec
    ? todasFilas.filter(r => r.parcial === parcialSelec)
    : []

  const total = sesionesDelParcial.length
  const totalPaginas = Math.ceil(total / POR_PAGINA)
  const registros = sesionesDelParcial.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)

  // Si ya se registró asistencia hoy en CUALQUIER parcial de esta asignatura/grupo,
  // se bloquea tomar una nueva asistencia hoy en otro parcial.
  const registroHoy = todasFilas.find(r => r.fecha === hoy) ?? null
  const yaRegistradoHoy = Boolean(registroHoy)
  const parcialParaVer = registroHoy?.parcial ?? parcialSelec

  function manejarSeleccionParcial(key: ParcialKey) {
    setParcialSelec(key)
    setPagina(1)
    onCambiarParcial?.(key)
  }

  return (
    <div className="confirmar-wrap" style={{ minHeight: '100vh', background: '#f0f4fa', padding: '1.25rem 0.75rem 2rem' }}>
      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
        @keyframes slideIn { from{opacity:0;transform:translateY(-6px)} to{opacity:1;transform:translateY(0)} }
        .confirmar-grid { display:grid; gap:1.25rem; align-items: stretch; }
        .confirmar-card {
          background: white;
          border: 1px solid #f0f0f5;
          border-radius: 1rem;
          box-shadow: 0 4px 20px rgba(0,0,0,0.05);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          min-height: 520px;
        }
        .parcial-grid {
          flex: 1;
          display: grid;
          grid-template-columns: 1fr;
          grid-auto-rows: minmax(72px, 1fr);
          gap: 0.75rem;
          width: 100%;
          height: 100%;
        }
        .parcial-btn {
          display: flex;
          align-items: center;
          gap: 0.875rem;
          padding: 0.875rem 1rem;
          border-radius: 0.875rem;
          cursor: pointer;
          width: 100%;
          height: 100%;
          transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
        }
        .parcial-btn:hover {
          transform: translateY(-1px);
          border-color: #94a3b8 !important;
        }
        @media(min-width:640px) {
          .parcial-grid {
            grid-template-columns: 1fr 1fr;
            grid-template-rows: 1fr 1fr;
            grid-auto-rows: auto;
          }
        }
        @media(min-width:768px) {
          .confirmar-grid { grid-template-columns:1fr 1fr; gap:1.5rem; }
          .confirmar-wrap { padding: 1.5rem 1.25rem 3rem; }
        }
      `}</style>

      {/* Header */}
      <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', marginBottom:'1.25rem' }}>
        <button onClick={onBack}
          style={{ width:36, height:36, borderRadius:10, background:'white', border:'1px solid #e2e8f0', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', color:'#475569', flexShrink:0, boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <div>
          <h1 style={{ fontSize:'1rem', fontWeight:700, color:'#1e3a5f', margin:0, fontFamily:'Outfit, sans-serif' }}>{asignatura.nombre}</h1>
          <p style={{ fontSize:'0.72rem', color:'#94a3b8', margin:0 }}>Grupo {grupo.numero} · {grupo.grado}° Semestre</p>
        </div>
      </div>

      <div className="confirmar-grid">

        {/* Card izquierda — acción del día */}
        <div className="confirmar-card" style={{ padding: '2.5rem 1.5rem 1.75rem' }}>
          <div>
            <p style={{ color:'#1e3a5f', fontSize:'2.25rem', fontWeight:800, fontFamily:'Outfit, sans-serif', lineHeight:1.1, textTransform:'capitalize', marginBottom:'0.5rem' }}>
              {new Date().toLocaleDateString('es-MX', { weekday:'long', day:'numeric', month:'long' })}
            </p>
            <p style={{ fontSize:'0.8rem', color:'#94a3b8', marginBottom:'0.25rem' }}>{new Date().getFullYear()}</p>
            <div style={{ height:1, background:'#f4f4f8', margin:'1.25rem 0' }}/>
            <div style={{ display:'flex', alignItems:'center', gap:'0.625rem' }}>
              <div style={{ width:36, height:36, borderRadius:10, background:'#f4f4f8', border:'1px solid #ebebf0', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                <span style={{ fontSize:'1.1rem', lineHeight:1 }}>📖</span>
              </div>
              <p style={{ fontSize:'0.82rem', color:'#475569', fontWeight:500, lineHeight:1.3 }}>{asignatura.nombre}</p>
            </div>
            {parcialInfo && (
              <div style={{ marginTop:'0.875rem', display:'inline-flex', alignItems:'center', gap:6, padding:'4px 10px', borderRadius:9999, background:'#f1f5f9', border:'1px solid #cbd5e1' }}>
                <span style={{ fontSize:'0.68rem', fontWeight:700, color:'#334155' }}>
                  {parcialInfo.titulo}
                </span>
              </div>
            )}
          </div>

          {/* Botones empujados hacia abajo de la card */}
          <div style={{ marginTop: 'auto', paddingTop: '1.5rem' }}>
            {!docenteId || loadingHist ? (
              <div style={{ width:'100%', height:48, borderRadius:'0.875rem', background:'#f4f4f8', animation:'pulse 1.5s ease-in-out infinite' }}/>
            ) : yaRegistradoHoy ? (
              <div style={{ display:'flex', gap:'0.75rem', alignItems:'center', width:'100%' }}>
                <div style={{ flex:1, padding:'0.75rem 1rem', borderRadius:'0.875rem', background:'#f0fdf4', border:'1px solid #bbf7d0', display:'flex', alignItems:'center', gap:'0.5rem' }}>
                  <svg width="15" height="15" fill="none" stroke="#16a34a" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  <span style={{ fontSize:'0.8rem', color:'#16a34a', fontWeight:600 }}>
                    Ya has registrado este día
                    {registroHoy && parcialSelec && registroHoy.parcial !== parcialSelec
                      ? ` (${OPCIONES_PARCIAL.find(p => p.key === registroHoy.parcial)?.titulo ?? ''})`
                      : ''}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!parcialParaVer}
                  onClick={() => {
                    if (!parcialParaVer) return
                    if (onEditarFecha) onEditarFecha(hoy, parcialParaVer)
                    else onConfirmar(parcialParaVer)
                  }}
                  title="Ver asistencia de hoy"
                  style={{
                    padding:'0.75rem 1.25rem',
                    background: '#eff6ff',
                    color: '#2563eb',
                    border: '1.5px solid #bfdbfe',
                    borderRadius:'0.875rem',
                    cursor: 'pointer',
                    fontWeight:600,
                    fontSize:'0.85rem',
                    display:'inline-flex',
                    alignItems:'center',
                    gap:'0.35rem',
                  }}
                >
                  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>
                  </svg>
                  Ver
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={parcialBloqueado}
                onClick={() => { if (parcialSelec) onConfirmar(parcialSelec) }}
                style={{
                  width:'100%',
                  background: parcialBloqueado ? '#cbd5e1' : 'linear-gradient(135deg, #1e6fcc, #155ca0)',
                  color: parcialBloqueado ? '#64748b' : 'white',
                  border:'none',
                  borderRadius:'0.875rem',
                  cursor: parcialBloqueado ? 'not-allowed' : 'pointer',
                  opacity: parcialBloqueado ? 0.75 : 1,
                  fontWeight:700,
                  padding:'0.875rem',
                  fontSize:'0.9rem',
                  transition:'all 0.15s ease',
                }}
              >
                {parcialBloqueado ? 'Selecciona un parcial para tomar asistencia' : 'Tomar asistencia ahora →'}
              </button>
            )}
          </div>
        </div>

        {/* Card derecha — selección de parcial e historial */}
        <div className="confirmar-card">
          <div style={{ padding:'1.25rem 1.25rem', borderBottom:'1px solid #f4f4f8', display:'flex', alignItems:'center', justifyContent:'space-between', gap:'0.5rem' }}>
            <div style={{ minWidth:0 }}>
              <p style={{ fontSize:'0.875rem', fontWeight:700, color:'#1e3a5f', margin:0 }}>Historial de asistencias</p>
              <p style={{ fontSize:'0.72rem', color:'#94a3b8', margin:'0.2rem 0 0' }}>
                {parcialInfo
                  ? `${parcialInfo.titulo} · ${formatearConteoSesiones(total)}`
                  : 'Selecciona un parcial para continuar'}
              </p>
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:'0.5rem', flexShrink:0 }}>
              {parcialInfo && (
                <button
                  type="button"
                  onClick={() => setParcialSelec(null)}
                  style={{
                    fontSize:'0.68rem',
                    fontWeight:600,
                    color:'#334155',
                    background:'#f1f5f9',
                    border:'1px solid #cbd5e1',
                    borderRadius:8,
                    padding:'4px 9px',
                    cursor:'pointer',
                  }}
                >
                  Cambiar parcial
                </button>
              )}
              <div style={{ width:36, height:36, borderRadius:10, background:'#f4f4f8', display:'flex', alignItems:'center', justifyContent:'center' }}>
                <span style={{ fontSize:'1.1rem', lineHeight:1 }}>📅</span>
              </div>
            </div>
          </div>

          {!parcialSelec ? (
            <SelectorParcialHistorial
              parcialSelec={parcialSelec}
              onSeleccionar={manejarSeleccionParcial}
              conteoPorParcial={conteoPorParcial}
              loading={loadingHist}
            />
          ) : (
            <>
              {fechaEditadaExito && (
                <div style={{ margin:'0.75rem 1rem 0', padding:'0.625rem 0.875rem', borderRadius:10, background:'#f0fdf4', border:'1px solid #86efac', display:'flex', alignItems:'center', gap:'0.5rem', animation:'slideIn 0.3s ease' }}>
                  <svg width="13" height="13" fill="none" stroke="#16a34a" strokeWidth="2.5" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6L9 17l-5-5"/>
                  </svg>
                  <span style={{ fontSize:'0.72rem', fontWeight:600, color:'#16a34a' }}>
                    Editado correctamente · {formatFechaLegible(fechaEditadaExito)}
                  </span>
                </div>
              )}

              <div style={{ flex:1, overflowY:'auto', maxHeight:320 }}>
                {loadingHist ? (
                  <div style={{ display:'flex', justifyContent:'center', padding:'3rem' }}>
                    <div className="w-8 h-8 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin"/>
                  </div>
                ) : registros.length === 0 ? (
                  <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'3rem', gap:'0.5rem' }}>
                    <div style={{ width:40, height:40, borderRadius:12, background:'#f4f4f8', display:'flex', alignItems:'center', justifyContent:'center' }}>
                      <span style={{ fontSize:'1.25rem', lineHeight:1 }}>📅</span>
                    </div>
                    <p style={{ fontSize:'0.8rem', color:'#94a3b8', margin:0 }}>0 sesiones en {parcialInfo?.titulo}</p>
                  </div>
                ) : registros.map((reg, idx) => {
                  const esHoy = reg.fecha === hoy
                  const fueEditado = reg.updated_at &&
                    new Date(reg.updated_at).toDateString() !== new Date(reg.fecha + 'T12:00:00').toDateString()
                  return (
                    <div key={`${reg.parcial}-${reg.fecha}`}
                      style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0.75rem 1.25rem', borderBottom: idx < registros.length - 1 ? '1px solid #f7f7fb' : 'none', transition:'background 0.12s' }}
                      onMouseEnter={e => (e.currentTarget.style.background = '#fafafa')}
                      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                      <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', minWidth:0 }}>
                        <div style={{ width:34, height:34, borderRadius:9, flexShrink:0, background: esHoy ? '#eff6ff' : '#f4f4f8', display:'flex', alignItems:'center', justifyContent:'center', border: esHoy ? '1px solid #bfdbfe' : '1px solid #ebebf0' }}>
                          <span style={{ fontSize:'0.9rem', lineHeight:1 }}>📅</span>
                        </div>
                        <div style={{ minWidth:0 }}>
                          <p style={{ fontSize:'0.8rem', fontWeight:600, color: esHoy ? '#2563eb' : '#1e3a5f', margin:0, textTransform:'capitalize' }}>
                            {formatFechaLegible(reg.fecha)}
                            {esHoy && <span style={{ marginLeft:6, fontSize:'0.65rem', fontWeight:700, color:'#2563eb', background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:9999, padding:'1px 7px' }}>Hoy</span>}
                          </p>
                          {fueEditado ? (
                            <p style={{ fontSize:'0.65rem', color:'#d97706', margin:'0.15rem 0 0', fontWeight:500 }}>
                              ✏️ Editado: {formatFechaHora(reg.updated_at!)}
                            </p>
                          ) : (
                            <p style={{ fontSize:'0.65rem', color:'#94a3b8', margin:'0.15rem 0 0' }}>Registrada</p>
                          )}
                        </div>
                      </div>
                      <div style={{ display:'flex', alignItems:'center', gap:'0.5rem', flexShrink:0 }}>
                        <span style={{ fontSize:'0.65rem', fontWeight:700, padding:'2px 8px', borderRadius:9999, background:'#f0fdf4', color:'#16a34a', border:'1px solid #bbf7d0' }}>✓</span>
                        {onEditarFecha && (
                          <button onClick={() => onEditarFecha(reg.fecha, reg.parcial)}
                            style={{ fontSize:'0.68rem', fontWeight:600, color:'#2563eb', background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'3px 10px', cursor:'pointer', whiteSpace:'nowrap', display:'inline-flex', alignItems:'center', gap:'0.3rem' }}>
                            <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>
                            </svg>
                            Ver
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Paginación en la tarjeta de historial */}
              {totalPaginas > 1 ? (
                <div style={{ padding:'0.75rem 1.25rem', borderTop:'1px solid #f4f4f8', display:'flex', alignItems:'center', justifyContent:'center', gap:'0.375rem', minHeight: '52px' }}>
                  <button onClick={() => setPagina(p => Math.max(1, p - 1))} disabled={pagina === 1}
                    style={{ width:28, height:28, borderRadius:8, border:'1px solid #e5e5ea', background:'white', cursor: pagina === 1 ? 'not-allowed' : 'pointer', opacity: pagina === 1 ? 0.4 : 1, display:'flex', alignItems:'center', justifyContent:'center' }}>
                    <svg width="12" height="12" fill="none" stroke="#3a3a3c" strokeWidth="2.5" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M15 18l-6-6 6-6"/>
                    </svg>
                  </button>
                  {Array.from({ length: totalPaginas }, (_, i) => i + 1).map(p => (
                    <button key={p} onClick={() => setPagina(p)}
                      style={{ width:28, height:28, borderRadius:8, border: p === pagina ? 'none' : '1px solid #e5e5ea', background: p === pagina ? '#1c1c1e' : 'white', color: p === pagina ? 'white' : '#3a3a3c', fontSize:'0.72rem', fontWeight: p === pagina ? 700 : 500, cursor:'pointer' }}>
                      {p}
                    </button>
                  ))}
                  <button onClick={() => setPagina(p => Math.min(totalPaginas, p + 1))} disabled={pagina === totalPaginas}
                    style={{ width:28, height:28, borderRadius:8, border:'1px solid #e5e5ea', background:'white', cursor: pagina === totalPaginas ? 'not-allowed' : 'pointer', opacity: pagina === totalPaginas ? 0.4 : 1, display:'flex', alignItems:'center', justifyContent:'center' }}>
                    <svg width="12" height="12" fill="none" stroke="#3a3a3c" strokeWidth="2.5" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 18l6-6-6-6"/>
                    </svg>
                  </button>
                </div>
              ) : (
                <div style={{ borderTop:'1px solid #f4f4f8', minHeight: '52px' }} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}