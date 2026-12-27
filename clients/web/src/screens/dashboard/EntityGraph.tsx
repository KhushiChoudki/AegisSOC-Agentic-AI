import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import { EmptyState } from '../../shared/ui'
import { Icon } from '../../shared/icons'

interface EntityNode {
  id: string
  label: string
  type: string
  severity?: string | null
  findingCount?: number | null
  metadata?: { findings?: string[] } | null
}

interface EntityLink {
  source: string
  target: string
  value?: number | null
  techniques?: string[] | null
}

interface EntityGraphData {
  nodes: EntityNode[]
  links: EntityLink[]
  metadata?: { total_findings?: number; unique_entities?: number; relationships?: number }
}

interface PositionedNode extends EntityNode {
  x: number
  y: number
}

const WIDTH = 1040
const HEIGHT = 600
const CENTER_X = WIDTH / 2
const CENTER_Y = HEIGHT / 2
const NODE_LIMIT = 48

const SEVERITY: Record<string, string> = {
  critical: 'var(--crit)',
  high: 'var(--high)',
  medium: '#c7a14a',
  low: 'var(--accent)',
}

function shortLabel(value: string, max = 19) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

export default function EntityGraph() {
  const [data, setData] = useState<EntityGraphData | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setPhase('loading')
    api.get<EntityGraphData>('/graph/entities', { params: { limit: 1000 } })
      .then((res) => {
        if (cancelled) return
        setData(res.data)
        setPhase('ready')
      })
      .catch(() => {
        if (!cancelled) setPhase('error')
      })
    return () => { cancelled = true }
  }, [reloadKey])

  const nodes = useMemo<PositionedNode[]>(() => {
    const visible = (data?.nodes ?? []).slice(0, NODE_LIMIT)
    const radius = Math.min(230, 72 + visible.length * 3.2)
    return visible.map((node, index) => {
      const angle = (index / Math.max(visible.length, 1)) * Math.PI * 2 - Math.PI / 2
      return {
        ...node,
        x: CENTER_X + Math.cos(angle) * radius,
        y: CENTER_Y + Math.sin(angle) * radius,
      }
    })
  }, [data])

  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  const visibleLinks = (data?.links ?? []).filter((link) => byId.has(link.source) && byId.has(link.target))
  const selected = nodes.find((node) => node.id === selectedId) ?? null

  if (phase === 'loading') return <EmptyState loading icon="graph" title="Loading entity graph…" />
  if (phase === 'error') {
    return <EmptyState error icon="alert" title="Couldn’t load entity graph" body="The graph API did not return entity relationships." primary={{ label: 'Retry', onClick: () => setReloadKey((key) => key + 1), icon: 'refresh' }} />
  }
  if (!data || data.nodes.length === 0) {
    return <EmptyState icon="graph" title="No entity relationships found" body="Findings are available, but their entity fields did not produce any IP, host, user, domain, port, or file relationships." />
  }

  return (
    <div className="flex flex-col gap-3 px-[22px] py-5">
      <section className="bg-panel border border-line rounded-lg shadow-panel overflow-hidden">
        <header className="flex items-center gap-3 px-[18px] py-[13px] border-b border-line-soft">
          <div>
            <h3 className="m-0 text-[14.5px]">Entity relationships</h3>
            <div className="text-xs text-tx-3 mt-1">
              {data.metadata?.unique_entities ?? data.nodes.length} entities · {data.metadata?.relationships ?? data.links.length} links · {data.metadata?.total_findings ?? 0} findings
            </div>
          </div>
          <span className="flex-1" />
          {data.nodes.length > NODE_LIMIT && <span className="text-xs text-tx-3">Showing {NODE_LIMIT} of {data.nodes.length}</span>}
          <button className="btn ghost icon" title="Refresh graph" onClick={() => setReloadKey((key) => key + 1)}><Icon name="refresh" /></button>
        </header>

        <div className="w-full overflow-auto">
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Entity relationship graph" className="block w-full min-w-[720px]">
            <defs>
              <radialGradient id="entity-graph-bg"><stop offset="0%" stopColor="var(--accent)" stopOpacity=".08" /><stop offset="100%" stopColor="var(--bg)" stopOpacity="0" /></radialGradient>
            </defs>
            <rect width={WIDTH} height={HEIGHT} fill="var(--bg)" />
            <circle cx={CENTER_X} cy={CENTER_Y} r="270" fill="url(#entity-graph-bg)" />
            {visibleLinks.map((link, index) => {
              const source = byId.get(link.source)!
              const target = byId.get(link.target)!
              return <line key={`${link.source}:${link.target}:${index}`} x1={source.x} y1={source.y} x2={target.x} y2={target.y} stroke="var(--line)" strokeWidth={Math.min(3, 1 + (link.value ?? 1) * 0.3)} opacity=".75"><title>{`${source.label} connected to ${target.label}${link.value ? ` · ${link.value} findings` : ''}`}</title></line>
            })}
            {nodes.map((node) => {
              const fill = SEVERITY[(node.severity ?? '').toLowerCase()] ?? 'var(--accent)'
              const radius = Math.min(24, 13 + Math.log2((node.findingCount ?? 1) + 1) * 3)
              const active = selectedId === node.id
              return (
                <g key={node.id} role="button" tabIndex={0} aria-label={`${node.type}: ${node.label}`} onClick={() => setSelectedId(active ? null : node.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedId(active ? null : node.id) }} style={{ cursor: 'pointer' }}>
                  <circle cx={node.x} cy={node.y} r={radius + (active ? 4 : 0)} fill={fill} fillOpacity={active ? '.3' : '.17'} stroke={fill} strokeWidth={active ? 2.5 : 1.5} />
                  <circle cx={node.x} cy={node.y} r={Math.max(5, radius * 0.34)} fill={fill} />
                  <text x={node.x} y={node.y + radius + 16} textAnchor="middle" fill="var(--tx-2)" fontSize="11">{shortLabel(node.label)}</text>
                  <title>{`${node.type}: ${node.label} · ${node.findingCount ?? 0} findings`}</title>
                </g>
              )
            })}
          </svg>
        </div>

        <footer className="flex flex-wrap gap-4 px-[18px] py-3 border-t border-line-soft text-xs text-tx-3">
          {Object.entries({ IP: 'var(--crit)', Host: 'var(--high)', User: 'var(--accent)', Domain: '#c7a14a', Port: 'var(--ok)', File: 'var(--med)' }).map(([label, color]) => <span key={label} className="inline-flex items-center gap-1.5"><i className="inline-block w-2 h-2 rounded-full" style={{ background: color }} />{label}</span>)}
        </footer>
      </section>

      {selected && (
        <section className="bg-panel border border-line rounded-lg shadow-panel px-[18px] py-4">
          <div className="flex items-start gap-3">
            <span className="chip">{selected.type.replace('_', ' ')}</span>
            <div className="min-w-0"><div className="font-semibold break-all">{selected.label}</div><div className="text-xs text-tx-3 mt-1">Seen in {selected.findingCount ?? 0} findings</div></div>
            <span className="flex-1" />
            <button className="btn ghost icon" title="Close entity details" onClick={() => setSelectedId(null)}><Icon name="close" size={14} /></button>
          </div>
        </section>
      )}
    </div>
  )
}
