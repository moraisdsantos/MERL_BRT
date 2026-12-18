export type Role = 'admin' | 'partner';
export type FormCode = 'F3' | 'F4' | 'F5PRE' | 'F5POS';
export const FORM_CODES: FormCode[] = ['F3','F4','F5PRE','F5POS'];
export const formLabel = (code: FormCode) => ({F3:'Form 3',F4:'Form 4',F5PRE:'Form 5 (Pré)',F5POS:'Form 5 (Pós)'} as const)[code];
export type ClassRow = { id: string; code: string; name: string; partner: string; starts_on?:string|null; ends_on?:string|null; followup_on?:string|null; shift?:string; level?:string; management_imported?:boolean };
// O código da turma é variável interna; a identificação visível é usina + turno.
export const classLabel = (c: ClassRow) => `${c.name}${c.shift?` · ${c.shift}`:''}`;
export const classLevel = (c: ClassRow) => c.level||'Básico';
// Regras de aplicação: F3 na primeira aula das turmas básicas; F4 para todas 3 semanas após a conclusão;
// F5 (Pré) na primeira e F5 (Pós) na última aula das turmas de nível intermediário.
export const formApplies = (c: ClassRow, code: FormCode) => code==='F4' ? true : code==='F3' ? classLevel(c)==='Básico' : classLevel(c)==='Intermediário';
export const formDue = (c: ClassRow, code: FormCode): string|null|undefined => code==='F4' ? c.followup_on : code==='F5POS' ? c.ends_on : c.starts_on;
export type Survey = { id: string; class_id: string; code: string; name: string; url: string; due_date: string | null; message_template: string };
export type Student = { id: string; urn: string; name: string; phone: string };
export type Enrollment = { class_id: string; student_id: string; excluded: boolean; exclusion_reason: string; attention?:string[]; review_pending?:boolean; attendance_verified?:boolean };
export type ResponseRow = { id: string; class_id: string; survey_id: string; student_id: string; responded_at: string; attention?:string[] };
export type AnswerRow = { response_id: string; answers: Record<string, unknown> };
export type Profile = { id: string; email: string; full_name: string; role: Role };
export type Assignment = { user_id: string; class_id: string };
export type Dataset = { classes: ClassRow[]; surveys: Survey[]; students: Student[]; enrollments: Enrollment[]; responses: ResponseRow[]; answers: AnswerRow[]; profiles: Profile[]; assignments: Assignment[]; submissions:Form4Submission[]; sources:SourceImport[]; issues:Issue[] };
export type MatchCandidate={student_id:string;class_id:string;score:number;reason:string};
export type Form4Submission={id:string;external_id:string;form_code?:FormCode;source_urn:string;source_name:string;source_phone:string;country:string;submitted_at:string|null;student_id:string|null;class_id:string|null;state:'linked'|'review'|'ignored';flags:string[];candidates:MatchCandidate[];answers:Record<string,unknown>;match_origin:'auto'|'manual';review_reason:string};
export type Issue={id:string;category:'frequencia'|'chamada'|'urn'|'formulario'|'safeguarding'|'outra';title:string;detail:string;recommendation:string;class_ids:string[];status:'aberta'|'resolvida';created_at:string;resolved_at:string|null;resolution_note:string};
export const ISSUE_CATEGORIES:[Issue['category'],string][]=[['frequencia','Frequência'],['chamada','Chamada'],['urn','URN'],['formulario','Formulário'],['safeguarding','Safeguarding'],['outra','Outra']];
export const submissionForm=(s:Form4Submission):FormCode=>s.form_code||'F4';
export type SourceImport={id:string;kind:'management'|'attendance'|'form4'|'form3'|'form5';filename:string;imported_at:string;row_count:number;metadata:Record<string,unknown>};
export type ImportKind = 'roster' | 'responses';
export type Mapping = { urn: string; name: string; phone: string; status: string; submittedAt: string };
export type ImportRow = { urn: string; name: string; phone: string; responded: boolean; submitted_at: string | null; answers: Record<string, unknown> };
export const DEFAULT_MESSAGE = 'Olá! Tudo bem? Aqui é a equipe do projeto SIDP. Sua participação na pesquisa {pesquisa}, da turma {turma}, é muito importante.\n\nVocê pode responder pelo link: {link}\n\nSua matrícula é {matricula}. Se já respondeu, por favor nos avise. Obrigado!\nEquipe MERL · ARCA';
export const emptyDataset = (): Dataset => ({classes:[],surveys:[],students:[],enrollments:[],responses:[],answers:[],profiles:[],assignments:[],submissions:[],sources:[],issues:[]});
export const normalizeURN = (value: unknown) => String(value ?? '').trim().toUpperCase().replace(/[–—]/g, '-');
export function whatsappPhone(value: unknown): string | null {
  const raw = String(value ?? '').trim();
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (!raw.startsWith('+') && !raw.startsWith('00') && (digits.length === 10 || digits.length === 11)) digits = '55' + digits;
  // Brazilian DDD + 8/9 digit local number, or explicit international E.164.
  if (digits.startsWith('55')) return /^55[1-9]\d(?:9\d{8}|[2-5]\d{7})$/.test(digits) ? digits : null;
  return /^(?:\+|00)/.test(raw) && /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}
export function renderMessage(template: string, student: Student, classroom: ClassRow, survey: Survey) {
  // Sem {nome}: as mensagens não carregam o nome da participante.
  const variables: Record<string,string> = {turma:classLabel(classroom),pesquisa:survey.name,link:survey.url,matricula:student.urn};
  return template.replace(/\{(turma|pesquisa|link|matricula)\}/g, (_, key:string) => variables[key]).replace(/\{(nome_completo|nome)\}\s?[,!]?\s?/g,'');
}
export const validSurveyUrl = (url: string) => { try { return new URL(url).protocol === 'https:'; } catch { return false; } };
// Celular e tablet abrem o aplicativo (api.whatsapp.com é link universal); no computador, o WhatsApp Web.
export const isMobileDevice = (ua = typeof navigator === 'undefined' ? '' : navigator.userAgent) =>
  /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
export function whatsappUrl(student: Student, classroom: ClassRow, survey: Survey, mobile = isMobileDevice()) {
  const phone = whatsappPhone(student.phone);
  if (!phone || !validSurveyUrl(survey.url)) return null;
  const host = mobile ? 'api.whatsapp.com' : 'web.whatsapp.com';
  return `https://${host}/send?phone=${phone}&text=${encodeURIComponent(renderMessage(survey.message_template,student,classroom,survey))}`;
}
export function classStudents(data: Dataset, classId: string) {
  const enrolled = new Map(data.enrollments.filter(e=>e.class_id===classId).map(e=>[e.student_id,e]));
  return data.students.filter(s=>enrolled.has(s.id)).map(s=>({...s,enrollment:enrolled.get(s.id)!})).sort((a,b)=>(a.name||a.urn).localeCompare(b.name||b.urn,'pt-BR'));
}
// Conta na turma quem assinou a frequência em pelo menos um dia OU respondeu algum formulário da turma.
// Quem está só na lista de inscrição, sem assinatura nem resposta, não foi: fica fora das contagens e listagens.
export function participated(data: Dataset, classId: string, s: { id: string; enrollment: Enrollment }) {
  if (s.enrollment.attendance_verified !== false) return true;
  const surveys = new Set(data.surveys.filter(v=>v.class_id===classId).map(v=>v.id));
  return data.responses.some(r=>r.student_id===s.id && surveys.has(r.survey_id));
}
// Turma sem PDF de frequência: a presença vem da chamada, sinalizada, e ninguém é descartado.
export const NO_PDF_FLAG = 'Presença pela chamada: turma sem PDF de frequência';
export const missingAttendancePdf = (data: Dataset, classId: string) =>
  data.enrollments.some(e=>e.class_id===classId && (e.attention||[]).some(a=>/sem PDF de frequ/i.test(a)));
export function responseFor(data: Dataset, surveyId: string, studentId: string) { return data.responses.find(r=>r.survey_id===surveyId && r.student_id===studentId); }
// Antes do prazo de aplicação (Form 4: 3 semanas após o fim das aulas) ninguém conta como pendente.
export function formOpen(c: ClassRow, code: FormCode, today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})) { const due=formDue(c,code); return !!due&&today>=due; }
// Habilitados: quem respondeu a linha de base da turma (Form 3 no básico, Form 5 Pré no intermediário).
// Só essas pessoas contam para os indicadores do programa, ou seja, para o Form 4 e o Form 5 (Pós).
export const baselineCode = (c: ClassRow): FormCode => classLevel(c)==='Intermediário' ? 'F5PRE' : 'F3';
export const isOutcomeForm = (code?: string) => code==='F4' || code==='F5POS';
export function habilitado(data: Dataset, classroom: ClassRow, s: { id: string }) {
  const base = data.surveys.find(v=>v.class_id===classroom.id && v.code===baselineCode(classroom));
  return !!base && !!responseFor(data, base.id, s.id);
}
// Quem entra na lista de um formulário: participantes para a linha de base, habilitados para Form 4 e Form 5 (Pós).
export function inScope(data: Dataset, classroom: ClassRow, code: string|undefined, s: { id: string; enrollment: Enrollment }) {
  return isOutcomeForm(code) ? habilitado(data, classroom, s) : participated(data, classroom.id, s);
}
export function stats(data:Dataset, classroom:ClassRow, survey?:Survey) {
  const students = classStudents(data,classroom.id).filter(s=>!s.enrollment.excluded&&inScope(data,classroom,survey?.code,s));
  const answered = survey ? students.filter(s=>responseFor(data,survey.id,s.id)).length : 0;
  const open = !!survey && formOpen(classroom, survey.code as FormCode);
  return {total:students.length,answered,pending:open?students.length-answered:0,waiting:survey&&!open?students.length-answered:0,percent:students.length? Math.round(100*answered/students.length):0};
}
// Totais de um formulário somando as turmas. No Form 4 e no Form 5 (Pós) só entram as turmas com a janela
// aberta (Form 4: 3 semanas após o fim; Form 5 Pós: última aula) e, dentro delas, só os habilitados:
// antes da janela a pessoa ainda não pode responder, então não conta no denominador nem na taxa.
export function formTotals(data:Dataset, classes:ClassRow[], code:FormCode, today?:string) {
  const out={total:0,answered:0,pending:0,waitingClasses:0};
  for (const c of classes) {
    const open=formOpen(c,code,today);
    if (isOutcomeForm(code)&&!open) { out.waitingClasses++; continue; }
    const st=stats(data,c,data.surveys.find(s=>s.class_id===c.id&&s.code===code));
    out.total+=st.total; out.answered+=st.answered; if (open) out.pending+=st.total-st.answered;
  }
  return out;
}
// Visão de todas as turmas: participantes, linha de base (F3 no básico, F5 Pré no intermediário)
// e os formulários finais entre quem já pode responder (prazo aberto).
export function overallStats(data:Dataset, classes:ClassRow[], today?:string) {
  const out={participants:0,baseline:0,f4:{eligible:0,answered:0},f5pos:{eligible:0,answered:0}};
  const survey=(c:ClassRow,code:FormCode)=>data.surveys.find(s=>s.class_id===c.id&&s.code===code);
  for (const c of classes) {
    const intermediate=classLevel(c)==='Intermediário';
    const base=stats(data,c,survey(c,baselineCode(c)));
    out.participants+=base.total; out.baseline+=base.answered;
    if (formOpen(c,'F4',today)) { const st=stats(data,c,survey(c,'F4')); out.f4.eligible+=st.total; out.f4.answered+=st.answered; }
    if (intermediate&&formOpen(c,'F5POS',today)) { const st=stats(data,c,survey(c,'F5POS')); out.f5pos.eligible+=st.total; out.f5pos.answered+=st.answered; }
  }
  return out;
}
const simplify = (s:unknown) => String(s??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function parseResponseStatus(value: unknown): boolean | null {
  const s=simplify(value);
  if (['sim','yes','true','1','respondido','respondeu','answered','completed','complete'].includes(s)) return true;
  if (['','nao','no','false','0','pendente','pending','nao respondeu','nao respondido','not answered','not responded'].includes(s)) return false;
  return null;
}
export function inferMapping(headers:string[]): Mapping {
  const find=(names:string[])=>headers.find(h=>names.includes(simplify(h)))||'';
  return {urn:find(['urn','matricula','numero de matricula','student_id','registration','id']),name:find(['nome','name','nome completo','student_name','full_name']),phone:find(['telefone','phone','whatsapp','celular','phone_number']),status:find(['status','respondido','respondeu','answered','response_status']),submittedAt:find(['submitted_at','submission_time','respondido_em','responded_at','data de resposta','_submission_time'])};
}
export function prepareImport(records:Record<string,unknown>[], mapping:Mapping, kind:ImportKind, existing:Student[]) {
  const rows:ImportRow[]=[]; const errors:string[]=[]; const warnings:string[]=[]; const seen=new Set<string>();
  records.forEach((raw,i)=>{
    if (Object.values(raw).every(v=>v===null || v===undefined || String(v).trim()==='')) return;
    const urn=normalizeURN(raw[mapping.urn]);
    const name=String(raw[mapping.name]??'').trim(); const phone=String(raw[mapping.phone]??'').trim();
    const rowErrors:string[]=[];
    if (!urn || /\s/.test(urn)) rowErrors.push('matrícula ausente ou com espaços');
    if (urn && seen.has(urn)) rowErrors.push(`matrícula duplicada (${urn})`);
    seen.add(urn);
    if (!name && !existing.some(s=>s.urn===urn)) rowErrors.push('nome obrigatório para novo participante');
    const responded=kind==='responses'?true:mapping.status?parseResponseStatus(raw[mapping.status]):false;
    if (responded===null) rowErrors.push('status não reconhecido');
    let submitted_at:string|null=null;
    const date=mapping.submittedAt ? raw[mapping.submittedAt] : null;
    if (responded && date!==null && date!==undefined && String(date).trim()!=='') {
      const parsed = date instanceof Date ? date : new Date(String(date));
      if(Number.isNaN(parsed.getTime())) rowErrors.push('data inválida; use o formato ISO (AAAA-MM-DD)');
      else submitted_at=parsed.toISOString();
    }
    if(phone && !whatsappPhone(phone)) warnings.push(`Linha ${i+2}: telefone inválido; WhatsApp ficará indisponível.`);
    if(rowErrors.length) errors.push(`Linha ${i+2}: ${rowErrors.join('; ')}.`);
    else rows.push({urn,name,phone,responded:responded!,submitted_at,answers:raw});
  });
  return {rows,errors,warnings};
}
