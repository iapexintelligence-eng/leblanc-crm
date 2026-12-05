import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// Placar de meta do time — vendido no mês (contratos), quanto falta por dia,
// ranking dos vendedores e simulador de fechamento (meta + comissão).
// Fonte: RPC leblanc.placar_meta (soma valor_final dos contratos pela data do contrato).

const brl = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const num = s => {
  if (typeof s === 'number') return s;
  const limpo = String(s || '').replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  return Number(limpo) || 0;
};
const hojeSP = () => new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()) + 'T12:00:00');
const mesAtualISO = () => { const h = hojeSP(); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}`; };
const nomeMes = iso => new Date(iso + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

// Dias de loja (segunda a sábado) que restam no mês, contando hoje.
function diasRestantes(mesISO) {
  const h = hojeSP();
  const [a, m] = mesISO.split('-').map(Number);
  if (a !== h.getFullYear() || m !== h.getMonth() + 1) return null;
  let d = 0;
  const fim = new Date(a, m, 0).getDate();
  for (let dia = h.getDate(); dia <= fim; dia++) if (new Date(a, m - 1, dia).getDay() !== 0) d++;
  return d;
}

const css = `
.pm{flex:1;overflow:auto;padding:22px 24px 40px;background:var(--bg);}
.pm.tv{position:fixed;inset:0;z-index:999;padding:36px 48px;}
.pm-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:18px;}
.pm-top select,.pm input,.pm select{padding:8px 10px;border:1px solid var(--border);border-radius:var(--r);background:#fff;font-family:'Jost',sans-serif;font-size:13px;}
.pm-btn{padding:8px 14px;border:1px solid var(--border);border-radius:var(--r);background:#fff;cursor:pointer;font-family:'Jost',sans-serif;font-size:12px;letter-spacing:.04em;}
.pm-btn.dark{background:var(--black);color:#fff;border-color:var(--black);}
.pm-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(300px,1fr);gap:18px;}
@media(max-width:900px){.pm-grid{grid-template-columns:1fr;}}
.pm-card{background:#fff;border:1px solid var(--border);border-radius:var(--r3);padding:22px;}
.pm-lbl{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--mid);}
.pm-big{font-family:'Cormorant Garamond',serif;font-size:64px;font-weight:500;line-height:1.05;margin:6px 0 4px;}
.pm.tv .pm-big{font-size:110px;}
.pm-bar{height:12px;background:#eeece8;border-radius:6px;overflow:hidden;margin:14px 0 6px;}
.pm-bar>div{height:100%;border-radius:6px;transition:width .4s;}
.pm-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:18px;}
.pm-kpi{border:1px solid var(--border);border-radius:var(--r2);padding:12px;}
.pm-kpi b{display:block;font-size:20px;font-weight:600;margin-top:4px;}
.pm.tv .pm-kpi b{font-size:30px;}
.pm-rk{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #f0eee9;}
.pm-pos{width:28px;font-family:'Cormorant Garamond',serif;font-size:24px;text-align:center;}
.pm-rk .nome{font-weight:500;font-size:14px;}
.pm.tv .pm-rk .nome{font-size:20px;}
.pm-mini{height:6px;background:#eeece8;border-radius:3px;margin-top:5px;overflow:hidden;}
.pm-mini>div{height:100%;background:var(--black);}
.pm-row{display:flex;justify-content:space-between;gap:10px;padding:7px 0;font-size:13px;border-bottom:1px dashed #eee;}
.pm-row span:first-child{color:var(--mid);}
.pm-field{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--mid);margin-bottom:12px;}
.pm-note{font-size:11px;color:var(--light);margin-top:10px;line-height:1.5;}
`;

export default function PlacarMeta({ supabase, isGerente, vendedores = [], vendorName, onIrPara }) {
  const [mes, setMes] = useState(mesAtualISO());
  const [linhas, setLinhas] = useState([]);
  const [config, setConfig] = useState({ meta_vendas_mensal: 700000, comissao_pct: null });
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [tv, setTv] = useState(false);
  const [atualizadoEm, setAtualizadoEm] = useState(null);
  const raiz = useRef(null);

  // simulador
  const [simValor, setSimValor] = useState('');
  const [simVend, setSimVend] = useState(vendorName || '');
  const [pct, setPct] = useState('');
  const [metaEdit, setMetaEdit] = useState('');

  const carregar = useCallback(async () => {
    const [r, c] = await Promise.all([
      supabase.schema('leblanc').rpc('placar_meta', { p_mes: mes + '-01' }),
      supabase.schema('leblanc').from('financeiro_config').select('meta_vendas_mensal, comissao_pct').eq('id', 1).maybeSingle(),
    ]);
    if (r.error) setErro('Não consegui carregar os contratos: ' + r.error.message);
    else { setErro(''); setLinhas(r.data || []); }
    if (c.data) {
      setConfig(c.data);
      setPct(p => p === '' && c.data.comissao_pct != null ? String(c.data.comissao_pct).replace('.', ',') : p);
    }
    setAtualizadoEm(new Date());
    setCarregando(false);
  }, [supabase, mes]);

  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { const t = setInterval(carregar, 60000); return () => clearInterval(t); }, [carregar]);
  useEffect(() => {
    const sair = () => { if (!document.fullscreenElement) setTv(false); };
    document.addEventListener('fullscreenchange', sair);
    return () => document.removeEventListener('fullscreenchange', sair);
  }, []);

  const meta = Number(config.meta_vendas_mensal) || 0;
  const vendido = linhas.reduce((s, l) => s + Number(l.total || 0), 0);
  const qtd = linhas.reduce((s, l) => s + Number(l.qtd || 0), 0);
  const falta = Math.max(meta - vendido, 0);
  const dias = diasRestantes(mes);
  const pctMeta = meta ? vendido / meta : 0;
  const corBarra = pctMeta >= 1 ? 'var(--green)' : pctMeta >= 0.6 ? 'var(--black)' : 'var(--amber)';

  // ranking inclui vendedores ativos com zero, para todos aparecerem no placar
  const ranking = useMemo(() => {
    const mapa = new Map(linhas.map(l => [l.vendedor, { ...l, total: Number(l.total), qtd: Number(l.qtd) }]));
    vendedores.forEach(v => { if (!mapa.has(v)) mapa.set(v, { vendedor: v, total: 0, qtd: 0 }); });
    return [...mapa.values()].sort((a, b) => b.total - a.total || a.vendedor.localeCompare(b.vendedor, 'pt-BR'));
  }, [linhas, vendedores]);
  const topo = ranking[0]?.total || 1;

  // simulação
  const valorSim = num(simValor);
  const pctNum = num(pct);
  const sim = useMemo(() => {
    if (!valorSim) return null;
    const novoVendido = vendido + valorSim;
    const novoFalta = Math.max(meta - novoVendido, 0);
    let antes = null, depois = null;
    if (simVend) {
      const idx = ranking.findIndex(r => r.vendedor === simVend);
      antes = idx >= 0 ? idx + 1 : null;
      const atual = ranking.find(r => r.vendedor === simVend)?.total || 0;
      const nova = ranking.map(r => r.vendedor === simVend ? { ...r, total: atual + valorSim } : r);
      if (idx < 0) nova.push({ vendedor: simVend, total: valorSim });
      nova.sort((a, b) => b.total - a.total);
      depois = nova.findIndex(r => r.vendedor === simVend) + 1;
    }
    return {
      novoVendido, novoFalta,
      novoPct: meta ? novoVendido / meta : 0,
      porDiaAntes: dias ? falta / dias : null,
      porDiaDepois: dias ? novoFalta / dias : null,
      antes, depois,
      comissao: pctNum ? valorSim * pctNum / 100 : null,
    };
  }, [valorSim, simVend, ranking, vendido, meta, falta, dias, pctNum]);

  async function salvarConfig(campos) {
    const { error } = await supabase.schema('leblanc').from('financeiro_config').update({ ...campos, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) { alert('Não foi possível salvar: ' + error.message); return; }
    carregar();
  }

  function alternarTv() {
    if (!tv) { raiz.current?.requestFullscreen?.().catch(() => {}); setTv(true); }
    else { if (document.fullscreenElement) document.exitFullscreen(); setTv(false); }
  }

  const meses = useMemo(() => {
    const h = hojeSP(); const out = [];
    for (let i = 0; i < 12; i++) { const d = new Date(h.getFullYear(), h.getMonth() - i, 1); out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
    return out;
  }, []);

  return (
    <div ref={raiz} className={`pm${tv ? ' tv' : ''}`}>
      <style>{css}</style>
      <div className="pm-top">
        <select aria-label="Mês" value={mes} onChange={e => { setCarregando(true); setMes(e.target.value); }}>
          {meses.map(m => <option key={m} value={m}>{nomeMes(m)}</option>)}
        </select>
        <button className="pm-btn" onClick={carregar}>Atualizar</button>
        <button className="pm-btn dark" onClick={alternarTv}>{tv ? 'Sair do modo balcão' : 'Modo balcão (tela cheia)'}</button>
        {atualizadoEm && <span className="pm-note" style={{ marginTop: 0 }}>Atualiza sozinho a cada minuto · última {atualizadoEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>}
      </div>
      {erro && <div className="pm-card" style={{ color: 'var(--red)', marginBottom: 16 }}>{erro}</div>}

      <div className="pm-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="pm-card">
            <div className="pm-lbl">Vendido em {nomeMes(mes)}</div>
            <div className="pm-big">{carregando ? '…' : brl(vendido)}</div>
            <div style={{ fontSize: 13, color: 'var(--mid)' }}>
              <b style={{ color: corBarra }}>{Math.round(pctMeta * 100)}%</b> da meta de {brl(meta)} · {qtd} {qtd === 1 ? 'contrato' : 'contratos'}
            </div>
            <div className="pm-bar"><div style={{ width: `${Math.min(pctMeta, 1) * 100}%`, background: corBarra }} /></div>
            <div className="pm-kpis">
              <div className="pm-kpi"><span className="pm-lbl">Falta pra meta</span><b>{falta ? brl(falta) : 'Meta batida 🎉'}</b></div>
              <div className="pm-kpi"><span className="pm-lbl">Falta por dia</span><b>{dias == null ? '—' : falta ? brl(falta / dias) : '—'}</b></div>
              <div className="pm-kpi"><span className="pm-lbl">Dias de loja restantes</span><b>{dias == null ? 'Mês fechado' : dias}</b></div>
            </div>
            {isGerente && !tv && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 14, flexWrap: 'wrap' }}>
                <span className="pm-note" style={{ marginTop: 0 }}>Meta mensal da loja:</span>
                <input inputMode="decimal" placeholder={String(meta)} value={metaEdit} onChange={e => setMetaEdit(e.target.value)} style={{ width: 130 }} />
                <button className="pm-btn" disabled={!num(metaEdit)} onClick={() => { salvarConfig({ meta_vendas_mensal: num(metaEdit) }); setMetaEdit(''); }}>Salvar meta</button>
              </div>
            )}
          </div>

          <div className="pm-card">
            <div className="pm-lbl" style={{ marginBottom: 6 }}>Ranking dos vendedores</div>
            {ranking.length === 0 && <div className="pm-note">Nenhum contrato neste mês ainda.</div>}
            {ranking.map((r, i) => (
              <div key={r.vendedor} className="pm-rk">
                <div className="pm-pos">{i < 3 && r.total > 0 ? ['🥇', '🥈', '🥉'][i] : i + 1}</div>
                <div style={{ flex: 1 }}>
                  <div className="nome">{r.vendedor}</div>
                  <div className="pm-mini"><div style={{ width: `${(r.total / topo) * 100}%` }} /></div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 600 }}>{brl(r.total)}</div>
                  <div style={{ fontSize: 11, color: 'var(--light)' }}>{r.qtd} {r.qtd === 1 ? 'contrato' : 'contratos'}</div>
                </div>
              </div>
            ))}
            <div className="pm-note">Conta os contratos pela data do contrato (valor final), exceto cancelados.</div>
          </div>
        </div>

        {!tv && (
          <div className="pm-card" style={{ alignSelf: 'start' }}>
            <div className="pm-lbl" style={{ marginBottom: 12 }}>Simular fechamento</div>
            <label className="pm-field">Valor do contrato
              <input inputMode="decimal" placeholder="Ex.: 85.000" value={simValor} onChange={e => setSimValor(e.target.value)} />
            </label>
            <label className="pm-field">Vendedor
              <select value={simVend} onChange={e => setSimVend(e.target.value)}>
                <option value="">— escolher —</option>
                {vendedores.map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
            <label className="pm-field">Comissão (%)
              <div style={{ display: 'flex', gap: 6 }}>
                <input inputMode="decimal" placeholder="Ex.: 3" value={pct} onChange={e => setPct(e.target.value)} style={{ flex: 1 }} />
                {isGerente && <button className="pm-btn" disabled={num(pct) === Number(config.comissao_pct)} onClick={() => salvarConfig({ comissao_pct: num(pct) || null })}>Salvar padrão</button>}
              </div>
            </label>

            {sim ? (
              <div style={{ marginTop: 6 }}>
                <div className="pm-row"><span>Vendido no mês</span><span>{brl(vendido)} → <b>{brl(sim.novoVendido)}</b></span></div>
                <div className="pm-row"><span>% da meta</span><span>{Math.round(pctMeta * 100)}% → <b>{Math.round(sim.novoPct * 100)}%</b></span></div>
                <div className="pm-row"><span>Falta pra meta</span><span><b>{sim.novoFalta ? brl(sim.novoFalta) : 'Meta batida'}</b></span></div>
                {sim.porDiaDepois != null && <div className="pm-row"><span>Falta por dia</span><span>{brl(sim.porDiaAntes)} → <b>{brl(sim.porDiaDepois)}</b></span></div>}
                {sim.depois && <div className="pm-row"><span>Posição de {simVend}</span><span>{sim.antes ? `${sim.antes}º` : '—'} → <b>{sim.depois}º</b></span></div>}
                <div className="pm-row"><span>Comissão estimada</span><span><b>{sim.comissao != null ? brl(sim.comissao) : 'informe o %'}</b></span></div>
              </div>
            ) : <div className="pm-note">Digite um valor para ver o impacto na meta, no ranking e na comissão.</div>}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 18 }}>
              <button className="pm-btn dark" onClick={() => onIrPara?.('orcamentos')}>Simular pagamento do cliente</button>
              <button className="pm-btn" onClick={() => onIrPara?.('contratos')}>Subir contrato assinado</button>
            </div>
            <div className="pm-note">Pagamento (Santander, Sicoob, Cielo) e upload abrem o Financeiro. O contrato entra no placar assim que é registrado lá. Comissão é estimativa sobre o valor final.</div>
          </div>
        )}
      </div>
    </div>
  );
}
