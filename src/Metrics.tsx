import { useMemo,useState } from 'react';
import { PieChart } from 'lucide-react';
import { classLevel,submissionForm,type Dataset } from './domain';

// Dimensões demográficas do Kobo, detectadas pelo nome da coluna no export.
// Os valores chegam como códigos do formulário (ex.: "4__brown_mixed_race_parda");
// cada dimensão traduz os códigos para os rótulos em português usados no Brasil.
type Option={label:string;match:RegExp};
type Dimension={label:string;column:RegExp;options:Option[];showEmpty?:boolean};
const prefer:Option={label:'Prefiro não responder',match:/prefer/i};
const dontKnow:Option={label:'Não sei',match:/don_?t_know/i};
const DIMENSIONS:Dimension[]=[
  {label:'Gênero',column:/SN1?8_How/i,options:[{label:'Feminino',match:/female/i},{label:'Masculino',match:/(^|_)male/i},{label:'Outro',match:/other/i},prefer]},
  {label:'Faixa etária',column:/SN1?7_Which_age/i,options:[{label:'18 a 24 anos',match:/18_+24/},{label:'25 a 35 anos',match:/25_+35/},{label:'36 a 55 anos',match:/36_+55/},{label:'Acima de 55 anos',match:/over_55/i},prefer]},
  {label:'Raça/cor',column:/SN1?9_What_is_your_race/i,showEmpty:true,options:[{label:'Branca',match:/white/i},{label:'Preta',match:/black/i},{label:'Amarela',match:/yellow|asian/i},{label:'Parda',match:/brown|parda/i},{label:'Indígena',match:/indig|^5__/i},prefer]},
  {label:'Escolaridade',column:/SN(13|23)_What_is_the_highest/i,options:[{label:'Educação não formal',match:/non_formal/i},{label:'Ensino fundamental',match:/primary/i},{label:'Ensino médio',match:/secondary/i},{label:'Ensino técnico ou profissionalizante',match:/technical|vocational/i},{label:'Ensino superior',match:/university/i},dontKnow,prefer]},
  {label:'Estado civil',column:/SN(10|20)_What_is_your_current_status/i,options:[{label:'Solteira(o)',match:/single/i},{label:'Casada(o)',match:/married/i},{label:'Divorciada(o) ou separada(o)',match:/divorced|separated/i},{label:'Viúva(o)',match:/widow/i},dontKnow,prefer]},
  {label:'Renda atual',column:/SN1_Do_you_currently_earn/i,options:[
    {label:'Não tem renda',match:/^1__no$/i},
    {label:'Diária ou bico',match:/^2__yes___daily_wage/i},
    {label:'Emprego formal assalariado',match:/^3__yes___formal_salaried_job/i},
    {label:'Conta própria ou negócio próprio',match:/self_employed/i},
    {label:'Diária e negócio próprio',match:/both_daily_wage_side_business/i},
    {label:'Emprego assalariado e negócio próprio',match:/salaried.*side_?business|both_formal_salaried/i},
    {label:'Outro trabalho remunerado',match:/other_paid_work/i},
    prefer]},
  {label:'Pessoa com deficiência',column:/SN(11|21)_Living_with/i,options:[{label:'Sim',match:/yes/i},{label:'Não',match:/(^|_)no$/i},dontKnow,prefer]},
  {label:'Faixa de renda mensal (Brasil)',column:/SN2b_brazil/i,options:[1,2,3,4,5,6,7,8].map(n=>({label:`Faixa ${n}`,match:new RegExp(`_${n}$`)}))},
];
const classify=(dim:Dimension,value:string)=>dim.options.find(o=>o.match.test(value))?.label??'Outra resposta';

type Level='todos'|'Básico'|'Intermediário';
const answerOf=(dim:Dimension,answers:Record<string,unknown>)=>{const key=Object.keys(answers).find(k=>dim.column.test(k));const value=key?String(answers[key]??'').trim():'';return value?classify(dim,value):'';};

export default function Metrics({data}:{data:Dataset}){
  const [level,setLevel]=useState<Level>('todos');
  const [region,setRegion]=useState('todas');
  const [profile,setProfile]=useState<Record<string,string>>({});
  const regions=useMemo(()=>Array.from(new Set(data.classes.map(c=>c.name))).sort((a,b)=>a.localeCompare(b,'pt-BR')),[data]);
  // Perfil vem da linha de base de cada turma: Form 3 no básico, Form 5 (Pré) no intermediário.
  // Só entram as pessoas habilitadas (com resposta vinculada à linha de base), uma por turma.
  const base=useMemo(()=>{
    const classes=new Map(data.classes.filter(c=>(level==='todos'||classLevel(c)===level)&&(region==='todas'||c.name===region)).map(c=>[c.id,c]));
    const byStudent=new Map<string,typeof data.submissions[number]>();
    for(const s of data.submissions){
      const c=classes.get(String(s.class_id));if(!c||s.state!=='linked'||submissionForm(s)!==(classLevel(c)==='Intermediário'?'F5PRE':'F3'))continue;
      const key=`${s.student_id}|${s.class_id}`;const prior=byStudent.get(key);
      if(!prior||String(s.submitted_at)>String(prior.submitted_at))byStudent.set(key,s);
    }
    return Array.from(byStudent.values());
  },[data,level,region]);
  const active=Object.entries(profile).filter(([,v])=>v&&v!=='todos');
  const linked=useMemo(()=>base.filter(s=>active.every(([dim,v])=>answerOf(DIMENSIONS.find(d=>d.label===dim)!,s.answers)===v)),[base,profile]);
  const filterOptions=useMemo(()=>DIMENSIONS.map(dim=>{const seen=new Set<string>(base.map(s=>answerOf(dim,s.answers)).filter(Boolean));const order=(l:string)=>{const i=dim.options.findIndex(o=>o.label===l);return i<0?99:i;};return {dim,options:Array.from(seen).sort((a:string,b:string)=>order(a)-order(b))};}).filter(f=>f.options.length>0),[base]);
  const dimensions=useMemo(()=>DIMENSIONS.map(dim=>{
    const counts=new Map<string,number>(dim.showEmpty?dim.options.map(o=>[o.label,0] as [string,number]):[]);
    for(const s of linked){const label=answerOf(dim,s.answers);if(label)counts.set(label,(counts.get(label)||0)+1);}
    const total=Array.from(counts.values()).reduce((a,b)=>a+b,0);
    const order=(l:string)=>{const i=dim.options.findIndex(o=>o.label===l);return i<0?99:i;};
    return {label:dim.label,total,rows:Array.from(counts.entries()).map(([label,n])=>({code:label,label,n})).sort((a,b)=>b.n-a.n||order(a.label)-order(b.label))};
  }).filter(d=>d.total>0),[linked]);
  const pct=(a:number,b:number)=>b?`${(a/b*100).toFixed(1).replace('.',',')}%`:'–';
  return <>
    <div className="page-heading"><div><h1>Métricas</h1><p>Perfil das pessoas habilitadas, pela linha de base de cada turma: Form 3 no básico e Form 5 (Pré) no intermediário. Contagens, nunca respostas individuais.</p></div></div>
    <div className="tabs level-tabs" role="group" aria-label="Nível">{([['todos','Todas'],['Básico','Básico'],['Intermediário','Intermediário']] as [Level,string][]).map(([id,label])=><button key={id} className={level===id?'selected':''} onClick={()=>setLevel(id)}>{label}</button>)}</div>
    <div className="class-filters">
      <select aria-label="Região" value={region} onChange={e=>setRegion(e.target.value)}><option value="todas">Todas as regiões</option>{regions.map(r=><option key={r} value={r}>{r}</option>)}</select>
      {filterOptions.map(({dim,options})=><select key={dim.label} aria-label={dim.label} className={profile[dim.label]&&profile[dim.label]!=='todos'?'active':''} value={profile[dim.label]||'todos'} onChange={e=>setProfile({...profile,[dim.label]:e.target.value})}><option value="todos">{dim.label}: todos</option>{options.map(o=><option key={o} value={o}>{o}</option>)}</select>)}
      {(active.length>0||region!=='todas')&&<button className="button secondary" onClick={()=>{setProfile({});setRegion('todas');}}>Limpar filtros</button>}
    </div>
    <div className="metrics compact"><div className="metric"><div><span>Pessoas habilitadas</span></div><strong>{linked.length}</strong>{active.length>0&&<small className="metric-hint">{pct(linked.length,base.length)} de {base.length} no recorte</small>}</div>
      <div className="metric"><div><span>Turmas</span></div><strong>{new Set(linked.map(s=>s.class_id)).size}</strong></div></div>
    {dimensions.length?<div className="metric-grid">{dimensions.map(d=><section className="panel metric-block" key={d.label}>
      <div className="metric-block-head"><h2>{d.label}</h2><span>{d.total} respostas</span></div>
      <ul className="bar-list">{d.rows.map(r=>{const p=d.total?r.n/d.total*100:0;return <li key={r.code} title={`${r.label}: ${r.n} (${p.toFixed(1).replace('.',',')}%)`}>
        <span className="bar-label">{r.label}</span>
        <span className="bar-track" aria-hidden="true"><span className="bar-fill" style={{width:`${Math.max(p,1.5)}%`}}/></span>
        <span className="bar-value">{r.n}<small>{p.toFixed(1).replace('.',',')}%</small></span>
      </li>;})}</ul>
    </section>)}</div>:<div className="empty"><PieChart size={25}/><p>Nenhuma pessoa habilitada neste recorte.</p></div>}
  </>;
}
