'use client'
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AlumnoDetalle, Calificacion } from './useAlumnoSearch'

type Props = {
  alumno: AlumnoDetalle
  onCerrar: () => void
  onDescargarBoleta?: (alumno: AlumnoDetalle, periodo: ParcialKey) => void
}

type ParcialKey = 'parcial_1' | 'parcial_2' | 'parcial_3' | 'final'
type VistaKey = 'general' | ParcialKey

const TABS: { key: VistaKey; label: string }[] = [
  { key: 'general',   label: 'General'            },
  { key: 'parcial_1', label: 'Parcial 1'          },
  { key: 'parcial_2', label: 'Parcial 2'          },
  { key: 'parcial_3', label: 'Parcial 3'          },
  { key: 'final',     label: 'Calificación Final' },
]

const PARCIALES_LISTA: { key: ParcialKey; nombre: string }[] = [
  { key: 'parcial_1', nombre: 'Parcial 1'          },
  { key: 'parcial_2', nombre: 'Parcial 2'          },
  { key: 'parcial_3', nombre: 'Parcial 3'          },
  { key: 'final',     nombre: 'Calificación Final' },
]

function getValorCalificacion(cal: Calificacion, vista: VistaKey): number | null {
  if (vista === 'general') return cal.promedio_asignatura
  return cal[vista]
}

function colorNota(v: number | null) {
  if (v === null) return '#64748b'
  return v >= 70 ? '#15803d' : '#b91c1c'
}

function bgNota(v: number | null) {
  if (v === null) return '#f8fafc'
  return v >= 70 ? '#f0fdf4' : '#fef2f2'
}

function colorAsistencia(pct: number | null) {
  if (pct === null) return '#64748b'
  if (pct >= 80) return '#15803d'
  if (pct >= 65) return '#b45309'
  return '#b91c1c'
}

function formatearFechaCorta(iso: string): string {
  if (!iso) return 'Sin fecha'
  const partes = iso.slice(0, 10).split('-')
  if (partes.length !== 3) return iso
  const [y, m, d] = partes
  const dt = new Date(Number(y), Number(m) - 1, Number(d))
  if (Number.isNaN(dt.getTime())) return iso
  return dt.toLocaleDateString('es-MX', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function estiloEstadoAsistencia(estado: string): {
  texto: string
  color: string
  bg: string
  border: string
} {
  const e = estado.trim().toLowerCase()

  if (e === 'p' || e === 'presente') {
    return {
      texto: 'Presente',
      color: '#15803d',
      bg: '#f0fdf4',
      border: '#bbf7d0',
    }
  }

  if (e === 'a' || e === 'ausente' || e === 'falta') {
    return {
      texto: 'Ausente',
      color: '#b91c1c',
      bg: '#fef2f2',
      border: '#fecaca',
    }
  }

  if (e === 'j' || e === 'justificada') {
    return {
      texto: 'Justificada',
      color: '#b45309',
      bg: '#fffbeb',
      border: '#fde68a',
    }
  }

  if (e === 'r' || e === 'retardo') {
    return {
      texto: 'Retardo',
      color: '#6d28d9',
      bg: '#f5f3ff',
      border: '#ddd6fe',
    }
  }

  return {
    texto: estado || 'Asistencia',
    color: '#334155',
    bg: '#f1f5f9',
    border: '#cbd5e1',
  }
}

// ─── Generador de PDF tipo boleta sin dependencias externas ──────────────────
function limpiarTextoPdf(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function envolverLineasPdf(texto: string, maxChars: number): string[] {
  const limpio = limpiarTextoPdf(texto).trim()
  if (!limpio) return ['']
  const palabras = limpio.split(/\s+/)
  const lineas: string[] = []
  let actual = ''

  for (const palabra of palabras) {
    if (palabra.length > maxChars) {
      if (actual) {
        lineas.push(actual)
        actual = ''
      }
      for (let i = 0; i < palabra.length; i += maxChars) {
        lineas.push(palabra.slice(i, i + maxChars))
      }
      continue
    }

    const candidata = actual ? `${actual} ${palabra}` : palabra
    if (candidata.length <= maxChars) {
      actual = candidata
    } else {
      lineas.push(actual)
      actual = palabra
    }
  }

  if (actual) lineas.push(actual)
  return lineas
}

function construirPdfBoletaBlob(alumno: AlumnoDetalle, periodo: ParcialKey): Blob {
  const periodoObj = PARCIALES_LISTA.find(p => p.key === periodo)
  const tituloPeriodo = periodoObj?.nombre ?? 'Calificación'

  const ops: string[] = []

  // Encabezado superior azul tipo boleta escolar
  ops.push('0.114 0.306 0.847 rg')
  ops.push('40 715 532 45 re f')

  ops.push('1 1 1 rg')
  ops.push('BT /F2 15 Tf 54 738 Td (BOLETA DE CALIFICACIONES) Tj ET')
  ops.push('BT /F1 9.5 Tf 54 723 Td (' + limpiarTextoPdf(tituloPeriodo.toUpperCase()) + ') Tj ET')

  // Caja de datos del alumno
  ops.push('0.973 0.980 0.988 rg')
  ops.push('40 652 532 54 re f')
  ops.push('0.800 0.835 0.878 RG 0.8 w')
  ops.push('40 652 532 54 re S')

  ops.push('0.059 0.090 0.165 rg')
  ops.push('BT /F2 10 Tf 52 688 Td (Alumno: ' + limpiarTextoPdf(alumno.nombre_completo) + ') Tj ET')
  ops.push('BT /F1 9.5 Tf 52 672 Td (Grupo: ' + limpiarTextoPdf(alumno.grupo_label) + ') Tj ET')
  ops.push('BT /F1 9.5 Tf 310 672 Td (Matricula: ' + limpiarTextoPdf(alumno.matricula) + ') Tj ET')

  // Encabezado de tabla: Asignatura (izquierda) | Calificacion (derecha)
  const tableLeft = 40
  const tableWidth = 532
  const calColWidth = 130
  const subjColWidth = tableWidth - calColWidth
  let y = 612

  ops.push('0.945 0.961 0.976 rg')
  ops.push(`${tableLeft} ${y} ${tableWidth} 24 re f`)
  ops.push('0.800 0.835 0.878 RG 0.8 w')
  ops.push(`${tableLeft} ${y} ${tableWidth} 24 re S`)
  ops.push(`${tableLeft + subjColWidth} ${y} m ${tableLeft + subjColWidth} ${y + 24} l S`)

  ops.push('0.200 0.255 0.333 rg')
  ops.push(`BT /F2 9.5 Tf ${tableLeft + 10} ${y + 8} Td (ASIGNATURA) Tj ET`)
  ops.push(`BT /F2 9.5 Tf ${tableLeft + subjColWidth + 12} ${y + 8} Td (CALIFICACION) Tj ET`)

  const filas = alumno.calificaciones.length > 0
    ? alumno.calificaciones
    : [{
        asignatura_id: 'sin-datos',
        asignatura_nombre: 'Sin asignaturas registradas',
        parcial_1: null,
        parcial_2: null,
        parcial_3: null,
        final: null,
        promedio_asignatura: null,
      }]

  for (const fila of filas) {
    const lineasSubj = envolverLineasPdf(fila.asignatura_nombre, 52)
    const rowHeight = Math.max(26, lineasSubj.length * 13 + 10)

    if (y - rowHeight < 65) {
      break
    }

    y -= rowHeight

    ops.push('1 1 1 rg')
    ops.push(`${tableLeft} ${y} ${tableWidth} ${rowHeight} re f`)
    ops.push('0.886 0.910 0.941 RG 0.7 w')
    ops.push(`${tableLeft} ${y} ${tableWidth} ${rowHeight} re S`)
    ops.push(`${tableLeft + subjColWidth} ${y} m ${tableLeft + subjColWidth} ${y + rowHeight} l S`)

    ops.push('0.059 0.090 0.165 rg')
    lineasSubj.forEach((linea, idx) => {
      const lineY = y + rowHeight - 14 - idx * 13
      ops.push(`BT /F1 9.5 Tf ${tableLeft + 10} ${lineY} Td (${linea}) Tj ET`)
    })

    const nota = fila[periodo]
    const textoNota = nota !== null && nota !== undefined ? String(nota) : 'Sin registro'
    const esAprobatoria = typeof nota === 'number' && nota >= 70
    const esReprobatoria = typeof nota === 'number' && nota < 70

    if (esAprobatoria) {
      ops.push('0.082 0.502 0.239 rg')
    } else if (esReprobatoria) {
      ops.push('0.725 0.110 0.110 rg')
    } else {
      ops.push('0.392 0.455 0.545 rg')
    }

    const midY = y + rowHeight / 2 - 3.5
    ops.push(`BT /F2 9.5 Tf ${tableLeft + subjColWidth + 12} ${midY} Td (${limpiarTextoPdf(textoNota)}) Tj ET`)
  }

  const streamContent = ops.join('\n')

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj',
    `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj`,
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]

  for (const obj of objects) {
    offsets.push(pdf.length)
    pdf += obj + '\n'
  }

  const xrefStart = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n`
  pdf += '0000000000 65535 f \n'
  for (let i = 1; i < offsets.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n'
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`

  return new Blob([pdf], { type: 'application/pdf' })
}

function descargarPdfBoleta(alumno: AlumnoDetalle, periodo: ParcialKey) {
  const blob = construirPdfBoletaBlob(alumno, periodo)
  const url = URL.createObjectURL(blob)
  const matriculaLimpia = alumno.matricula.replace(/[^A-Za-z0-9_-]/g, '_') || 'alumno'
  const nombreArchivo = `boleta_${matriculaLimpia}_${periodo}.pdf`

  const link = document.createElement('a')
  link.href = url
  link.download = nombreArchivo
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function AlumnoCard({ alumno, onCerrar, onDescargarBoleta }: Props) {
  const [vistaActiva, setVistaActiva] = useState<VistaKey>('general')
  const [asigFiltro, setAsigFiltro]   = useState<string>('TODAS')
  const [modalBoletaAbierto, setModalBoletaAbierto] = useState(false)

  const disponibilidadParciales = useMemo<Record<ParcialKey, boolean>>(() => {
    const check = (key: ParcialKey) =>
      alumno.calificaciones.some(c => c[key] !== null && c[key] !== undefined)

    return {
      parcial_1: check('parcial_1'),
      parcial_2: check('parcial_2'),
      parcial_3: check('parcial_3'),
      final:     check('final'),
    }
  }, [alumno.calificaciones])

  const primerDisponible = useMemo<ParcialKey | null>(() => {
    for (const p of PARCIALES_LISTA) {
      if (disponibilidadParciales[p.key]) return p.key
    }
    return null
  }, [disponibilidadParciales])

  const [parcialBoletaSel, setParcialBoletaSel] = useState<ParcialKey | null>(null)

  if (typeof window === 'undefined') return null

  const cals = alumno.calificaciones
  const calsFiltradas = asigFiltro === 'TODAS'
    ? cals
    : cals.filter(c => c.asignatura_id === asigFiltro)

  const esVistaParcial123 =
    vistaActiva === 'parcial_1' ||
    vistaActiva === 'parcial_2' ||
    vistaActiva === 'parcial_3'

  const columnasVisibles = vistaActiva === 'general'
    ? PARCIALES_LISTA
    : PARCIALES_LISTA.filter(p => p.key === vistaActiva)

  const asistenciaVista: number | null = esVistaParcial123
    ? (alumno.asistenciaPorParcial?.[vistaActiva] ?? null)
    : null

  const vistaActualObj = TABS.find(t => t.key === vistaActiva)
  const asisColor = colorAsistencia(asistenciaVista)

  const diasAsistidosParcial = esVistaParcial123
    ? (alumno.diasAsistenciaPorParcial?.[vistaActiva] ?? []).filter(d =>
        asigFiltro === 'TODAS' ? true : d.asignatura_id === asigFiltro
      )
    : []

  function abrirSelectorBoleta() {
    const inicial: ParcialKey | null =
      vistaActiva !== 'general' && disponibilidadParciales[vistaActiva]
        ? vistaActiva
        : primerDisponible
    setParcialBoletaSel(inicial)
    setModalBoletaAbierto(true)
  }

  function confirmarDescargaBoleta() {
    if (!parcialBoletaSel || !disponibilidadParciales[parcialBoletaSel]) return
    descargarPdfBoleta(alumno, parcialBoletaSel)
    if (onDescargarBoleta) {
      onDescargarBoleta(alumno, parcialBoletaSel)
    }
    setModalBoletaAbierto(false)
  }

  return createPortal(
    <div
      onClick={onCerrar}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        padding: '0.85rem',
      }}
    >
      <style>{`
        @keyframes modalIn {
          from { opacity: 0; transform: translateY(10px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>

      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: 'min(96vw, 840px)',
          maxHeight: '90vh',
          background: '#ffffff',
          borderRadius: '1.25rem',
          boxShadow: '0 24px 64px rgba(15, 23, 42, 0.18)',
          border: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'modalIn 0.22s ease',
          fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif',
        }}
      >
        {/* Encabezado limpio */}
        <div
          style={{
            background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 100%)',
            padding: '1.15rem 1.35rem',
            color: '#ffffff',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '0.75rem',
                  background: '#e2e8f0',
                  border: '1px solid #cbd5e1',
                  color: '#334155',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.1rem',
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                {alumno.nombre_completo.charAt(0)}
              </div>
              <div style={{ minWidth: 0 }}>
                <h2
                  style={{
                    margin: 0,
                    fontSize: '0.98rem',
                    fontWeight: 700,
                    lineHeight: 1.25,
                    overflowWrap: 'anywhere',
                  }}
                >
                  {alumno.nombre_completo}
                </h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.74rem', color: 'rgba(255, 255, 255, 0.9)' }}>
                  {alumno.grupo_label} · Matrícula {alumno.matricula}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar"
              style={{
                width: 30,
                height: 30,
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(255, 255, 255, 0.16)',
                color: '#ffffff',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Barra de controles: menú desplegable alineado con las pills */}
        <div
          style={{
            padding: '0.85rem 1.25rem',
            borderBottom: '1px solid #e2e8f0',
            background: '#f8fafc',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', flex: '1 1 250px', minWidth: 220 }}>
            <label
              htmlFor="select-asignatura-alumno"
              style={{ fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', color: '#475569', letterSpacing: '0.05em' }}
            >
              Asignatura
            </label>
            <select
              id="select-asignatura-alumno"
              value={asigFiltro}
              onChange={e => setAsigFiltro(e.target.value)}
              style={{
                width: '100%',
                height: 36,
                padding: '0 0.7rem',
                borderRadius: '0.65rem',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#0f172a',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              <option value="TODAS">Todas las asignaturas ({cals.length})</option>
              {cals.map(c => (
                <option key={c.asignatura_id} value={c.asignatura_id}>
                  {c.asignatura_nombre}
                </option>
              ))}
            </select>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.35rem',
              alignItems: 'center',
              height: 36,
            }}
          >
            {TABS.map(tab => {
              const activa = vistaActiva === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setVistaActiva(tab.key)}
                  style={{
                    height: 36,
                    padding: '0 0.75rem',
                    borderRadius: '0.65rem',
                    fontSize: '0.72rem',
                    fontWeight: activa ? 700 : 500,
                    cursor: 'pointer',
                    border: activa ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                    background: activa ? '#eff6ff' : '#ffffff',
                    color: activa ? '#1d4ed8' : '#475569',
                    whiteSpace: 'nowrap',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Cuerpo principal */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.25rem' }}>
          {/* Tabla grande y responsiva */}
          <div
            style={{
              width: '100%',
              overflowX: 'auto',
              border: '1px solid #e2e8f0',
              borderRadius: '0.9rem',
              background: '#ffffff',
              marginBottom: esVistaParcial123 ? '1rem' : 0,
            }}
          >
            {calsFiltradas.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>Sin registro</p>
              </div>
            ) : (
              <table
                style={{
                  width: '100%',
                  minWidth: vistaActiva === 'general' ? 640 : 420,
                  borderCollapse: 'collapse',
                  textAlign: 'left',
                }}
              >
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={{ padding: '0.7rem 0.9rem', fontSize: '0.7rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Asignatura
                    </th>
                    {columnasVisibles.map(col => (
                      <th
                        key={col.key}
                        style={{
                          padding: '0.7rem 0.85rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          color: vistaActiva === col.key ? '#1d4ed8' : '#334155',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          width: col.key === 'final' ? 145 : 120,
                        }}
                      >
                        {col.nombre}
                      </th>
                    ))}
                    {vistaActiva === 'general' && (
                      <th style={{ padding: '0.7rem 0.85rem', fontSize: '0.7rem', fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.04em', width: 110 }}>
                        Promedio
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {calsFiltradas.map((cal, idx) => {
                    const promedioGeneralAsig = getValorCalificacion(cal, 'general')
                    return (
                      <tr
                        key={cal.asignatura_id}
                        style={{
                          borderBottom: idx < calsFiltradas.length - 1 ? '1px solid #f1f5f9' : 'none',
                        }}
                      >
                        <td
                          style={{
                            padding: '0.8rem 0.9rem',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            color: '#0f172a',
                            lineHeight: 1.35,
                            overflowWrap: 'anywhere',
                            wordBreak: 'break-word',
                          }}
                        >
                          {cal.asignatura_nombre}
                        </td>

                        {columnasVisibles.map(col => {
                          const v = cal[col.key]
                          const resaltado = vistaActiva === col.key
                          return (
                            <td
                              key={col.key}
                              style={{
                                padding: '0.7rem 0.85rem',
                                fontSize: v !== null ? '0.84rem' : '0.72rem',
                                fontWeight: resaltado ? 800 : 700,
                                color: colorNota(v),
                                background: resaltado ? bgNota(v) : 'transparent',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {v !== null ? v : 'Sin registro'}
                            </td>
                          )
                        })}

                        {vistaActiva === 'general' && (
                          <td
                            style={{
                              padding: '0.7rem 0.85rem',
                              fontSize: promedioGeneralAsig !== null ? '0.86rem' : '0.72rem',
                              fontWeight: 800,
                              color: colorNota(promedioGeneralAsig),
                              background: bgNota(promedioGeneralAsig),
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {promedioGeneralAsig !== null ? promedioGeneralAsig : 'Sin registro'}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Bloque de asistencia: solo visible en Parcial 1, Parcial 2 y Parcial 3 */}
          {esVistaParcial123 && (
            <div
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: '0.9rem',
                padding: '0.85rem 0.95rem',
                background: '#f8fafc',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: '#475569', letterSpacing: '0.05em' }}>
                  Asistencia · {vistaActualObj?.label}
                </span>
                <span style={{ fontSize: '0.82rem', fontWeight: 800, color: asisColor }}>
                  {asistenciaVista !== null ? `${asistenciaVista}%` : 'Sin registro'}
                </span>
              </div>

              <div style={{ height: 6, background: '#e2e8f0', borderRadius: 9999, overflow: 'hidden', marginBottom: '0.75rem' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${asistenciaVista ?? 0}%`,
                    background: asisColor,
                    borderRadius: 9999,
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>

              <div
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '0.75rem',
                  background: '#ffffff',
                  padding: '0.7rem 0.8rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Días que asistió · {vistaActualObj?.label}
                  </span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#1d4ed8' }}>
                    {diasAsistidosParcial.length} {diasAsistidosParcial.length === 1 ? 'día' : 'días'}
                  </span>
                </div>

                {diasAsistidosParcial.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748b' }}>Sin registro</p>
                ) : (
                  <div
                    style={{
                      maxHeight: 190,
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem',
                    }}
                  >
                    {diasAsistidosParcial.map(dia => {
                      const pill = estiloEstadoAsistencia(dia.estado)
                      return (
                        <div
                          key={dia.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.65rem',
                            padding: '0.45rem 0.65rem',
                            borderRadius: '0.55rem',
                            background: '#f8fafc',
                            border: '1px solid #f1f5f9',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <p style={{ margin: 0, fontSize: '0.75rem', fontWeight: 700, color: '#0f172a', textTransform: 'capitalize' }}>
                              {formatearFechaCorta(dia.fecha)}
                            </p>
                            <p style={{ margin: '0.1rem 0 0', fontSize: '0.68rem', color: '#64748b', overflowWrap: 'anywhere' }}>
                              {dia.asignatura_nombre}
                            </p>
                          </div>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              color: pill.color,
                              background: pill.bg,
                              border: `1px solid ${pill.border}`,
                              borderRadius: 9999,
                              padding: '0.15rem 0.55rem',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            {pill.texto}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Pie con botones Regresar (azul) y Descargar boleta (rojo) */}
        <div
          style={{
            padding: '0.8rem 1.25rem',
            borderTop: '1px solid #e2e8f0',
            background: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={onCerrar}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.95rem',
              borderRadius: '0.7rem',
              border: '1px solid #1d4ed8',
              background: '#2563eb',
              color: '#ffffff',
              fontSize: '0.76rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            Regresar
          </button>

          <button
            type="button"
            onClick={abrirSelectorBoleta}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 0.95rem',
              borderRadius: '0.7rem',
              border: '1px solid #b91c1c',
              background: '#dc2626',
              color: '#ffffff',
              fontSize: '0.76rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Descargar boleta
          </button>
        </div>
      </div>

      {/* Selector previo de parcial o calificación final para descargar boleta en PDF */}
      {modalBoletaAbierto && (
        <div
          onClick={e => {
            e.stopPropagation()
            setModalBoletaAbierto(false)
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(4px)',
            padding: '1rem',
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: 'min(94vw, 420px)',
              background: '#ffffff',
              borderRadius: '1.1rem',
              border: '1px solid #e2e8f0',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
              padding: '1.15rem 1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem',
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                Seleccionar boleta a descargar
              </h3>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.74rem', color: '#64748b' }}>
                Elige el periodo disponible con registros para {alumno.nombre_completo}.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {PARCIALES_LISTA.map(p => {
                const disponible = disponibilidadParciales[p.key]
                const seleccionada = parcialBoletaSel === p.key && disponible
                return (
                  <button
                    key={p.key}
                    type="button"
                    disabled={!disponible}
                    onClick={() => setParcialBoletaSel(p.key)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.6rem 0.8rem',
                      borderRadius: '0.7rem',
                      border: seleccionada
                        ? '1.5px solid #1d4ed8'
                        : '1px solid #e2e8f0',
                      background: !disponible
                        ? '#f8fafc'
                        : seleccionada
                        ? '#eff6ff'
                        : '#ffffff',
                      color: !disponible
                        ? '#94a3b8'
                        : seleccionada
                        ? '#1d4ed8'
                        : '#0f172a',
                      fontSize: '0.78rem',
                      fontWeight: seleccionada ? 700 : 600,
                      cursor: disponible ? 'pointer' : 'not-allowed',
                      opacity: disponible ? 1 : 0.7,
                    }}
                  >
                    <span>{p.nombre}</span>
                    <span style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                      {disponible ? 'Disponible' : 'Sin registro'}
                    </span>
                  </button>
                )
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
              <button
                type="button"
                onClick={() => setModalBoletaAbierto(false)}
                style={{
                  padding: '0.5rem 0.85rem',
                  borderRadius: '0.65rem',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#334155',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>

              <button
                type="button"
                disabled={!parcialBoletaSel || !disponibilidadParciales[parcialBoletaSel]}
                onClick={confirmarDescargaBoleta}
                style={{
                  padding: '0.5rem 0.9rem',
                  borderRadius: '0.65rem',
                  border: '1px solid #b91c1c',
                  background: parcialBoletaSel && disponibilidadParciales[parcialBoletaSel] ? '#dc2626' : '#fca5a5',
                  color: '#ffffff',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: parcialBoletaSel && disponibilidadParciales[parcialBoletaSel] ? 'pointer' : 'not-allowed',
                }}
              >
                Descargar PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  )
}