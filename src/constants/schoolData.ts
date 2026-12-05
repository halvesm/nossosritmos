import type { AlertCategory, AlertStatus, CollaborationPreference, MoodId, SkillId } from '../types.ts';

export type SkillPillarId = 'comunicacao' | 'producao' | 'analise' | 'articulacao';

export interface SkillSectionDefinition {
  id: SkillPillarId;
  title: string;
  subtitle: string;
}

export const SKILL_SECTIONS: SkillSectionDefinition[] = [
  {
    id: 'comunicacao',
    title: 'Comunicação e Expressão',
    subtitle: 'Fala em público, cena, idiomas e mediação de grupo.',
  },
  {
    id: 'producao',
    title: 'Criação e Produção Digital',
    subtitle: 'Escrita, design visual, vídeo, foto e tecnologia.',
  },
  {
    id: 'analise',
    title: 'Pesquisa e Análise Prática',
    subtitle: 'Lógica, síntese de fontes e experimentação prática.',
  },
  {
    id: 'articulacao',
    title: 'Organização e Liderança',
    subtitle: 'Gestão de prazos, divisão de tarefas e articulação.',
  },
];

export interface SkillDefinition {
  id: SkillId;
  label: string;
  shortLabel: string;
  description: string;
  pillar: SkillPillarId;
}

export const SKILLS: SkillDefinition[] = [
  {
    id: 'oratoria',
    label: 'Oratória e Apresentação',
    shortLabel: 'Oratória',
    description: 'Falar em público, explicar ideias e apresentar seminários.',
    pillar: 'comunicacao',
  },
  {
    id: 'roteiro',
    label: 'Roteiro e Escrita',
    shortLabel: 'Roteiro e Escrita',
    description: 'Redigir textos, estruturar roteiros e revisar gramática.',
    pillar: 'producao',
  },
  {
    id: 'design',
    label: 'Design e Artes Visuais',
    shortLabel: 'Design e Artes',
    description: 'Montar slides, cartazes, ilustrações e identidade visual.',
    pillar: 'producao',
  },
  {
    id: 'logica',
    label: 'Lógica e Cálculo',
    shortLabel: 'Lógica e Cálculo',
    description: 'Resolver problemas matemáticos, gráficos e planilhas.',
    pillar: 'analise',
  },
  {
    id: 'pesquisa',
    label: 'Pesquisa e Síntese',
    shortLabel: 'Pesquisa',
    description: 'Buscar fontes confiáveis, ler textos e resumir dados.',
    pillar: 'analise',
  },
  {
    id: 'tecnologia',
    label: 'Tecnologia e Programação',
    shortLabel: 'Tecnologia',
    description: 'Usar ferramentas digitais, sites, planilhas avançadas e código.',
    pillar: 'producao',
  },
  {
    id: 'organizacao',
    label: 'Organização e Prazos',
    shortLabel: 'Organização',
    description: 'Dividir tarefas, acompanhar prazos e manter o ritmo.',
    pillar: 'articulacao',
  },
  {
    id: 'mediacao',
    label: 'Empatia e Mediação',
    shortLabel: 'Mediação',
    description: 'Ouvir todos os colegas e integrar quem é mais tímido.',
    pillar: 'comunicacao',
  },
  {
    id: 'edicao_video',
    label: 'Edição de Vídeo e Áudio',
    shortLabel: 'Vídeo e Áudio',
    description: 'Gravar, legendar e editar vídeos, podcasts ou reels.',
    pillar: 'producao',
  },
  {
    id: 'lideranca',
    label: 'Liderança e Articulação',
    shortLabel: 'Liderança',
    description: 'Ajudar o grupo a tomar decisões e unir diferentes ideias.',
    pillar: 'articulacao',
  },
  {
    id: 'fotografia',
    label: 'Fotografia e Registro',
    shortLabel: 'Fotografia',
    description: 'Capturar imagens, maquetes e registros visuais do projeto.',
    pillar: 'producao',
  },
  {
    id: 'teatro_expressao',
    label: 'Teatro e Expressão Corporal',
    shortLabel: 'Teatro e Cena',
    description: 'Atuar, encenar situações e usar criatividade corporal.',
    pillar: 'comunicacao',
  },
  {
    id: 'experimentacao',
    label: 'Experimentação e Prática',
    shortLabel: 'Prática / Lab',
    description: 'Montar maquetes, protótipos físicos e experimentos práticos.',
    pillar: 'analise',
  },
  {
    id: 'idiomas',
    label: 'Idiomas e Tradução',
    shortLabel: 'Idiomas',
    description: 'Ler referências em inglês ou espanhol e traduzir conteúdos.',
    pillar: 'comunicacao',
  },
];

export const SKILL_MAP: Record<SkillId, SkillDefinition> = SKILLS.reduce(
  (acc, skill) => {
    acc[skill.id] = skill;
    return acc;
  },
  {} as Record<SkillId, SkillDefinition>
);

export const MANAGEMENT_ROLES: string[] = [
  'Rede de Apoio',
  'Diretor(a)',
  'Coordenação Escolar',
  'Auxiliar',
  'Secretário(a)',
  'Orientação Educacional',
];

export const COLLABORATION_PREFERENCES: {
  id: CollaborationPreference;
  label: string;
  description: string;
}[] = [
  {
    id: 'apresentacao',
    label: 'Gosto de falar e apresentar',
    description: 'Sinto facilidade para expor o trabalho na frente da turma.',
  },
  {
    id: 'bastidores',
    label: 'Prefiro atuar nos bastidores',
    description: 'Sou mais tímido(a) para apresentar, mas produzo muito bem na escrita, arte ou pesquisa.',
  },
  {
    id: 'equilibrado',
    label: 'Me adapto ao que o grupo precisar',
    description: 'Posso tanto ajudar na produção quanto participar da apresentação.',
  },
];

export const SUBJECTS: string[] = [
  'Português',
  'Redação',
  'Matemática',
  'Biologia',
  'Física',
  'Química',
  'História',
  'Geografia',
  'Filosofia',
  'Sociologia',
  'Arte',
  'Educação Física',
  'Inglês',
  'Inglês Técnico',
  'Espanhol',
  'Projeto de Vida',
  'Formação Cidadã',
  'Mundo do Trabalho',
  'Empreendedorismo',
  'Informática Básica',
  'Educação Digital',
  'Projeto Interdisciplinar',
  'Administração Geral',
  'TGA',
  'Legislação Empresarial',
  'Prática de Rotinas Administrativas',
  'Marketing',
  'Logística',
  'Gestão de Vendas',
  'Gestão de Pessoas (G.D.P)',
  'Gestão de Startups',
  'Introdução ao Curso',
  'Noções de Direito',
  'Contabilidade Geral',
  'Contabilidade de Custos',
  'Contabilidade Societária',
  'Contabilidade Gerencial',
  'Anatomia',
  'Biossegurança',
  'Saúde Coletiva',
  'Farmacologia',
  'Cuidados Clínicos',
  'Urgência e Emergência',
  'Atenção Domiciliar',
  'HTML',
  'Lógica de Programação',
  'Design Gráfico',
  'Planejamento de Carreira',
  'Manutenção de Computadores',
  'Redes de Computadores',
  'Banco de Dados',
  'Gerência de Conteúdo',
];

export const TURMAS: string[] = [
  '1º A',
  '1º B',
  '1º C',
  '1º D',
  '2º A',
  '2º B',
  '2º C',
  '2º D',
  '3º A',
  '3º B',
  '3º C',
  '3º D',
];

export interface MoodDefinition {
  id: MoodId;
  label: string;
  shortLabel: string;
  description: string;
  polarity: 'good' | 'neutral' | 'bad';
  colorHex: string;
  bgTintClass: string;
  borderClass: string;
  textClass: string;
}

export const MOODS: MoodDefinition[] = [
  {
    id: 'acolhido',
    label: 'Acolhido(a) e Feliz',
    shortLabel: 'Acolhido(a)',
    description: 'Me senti incluído(a), respeitado(a) e em sintonia com a turma.',
    polarity: 'good',
    colorHex: '#6B1D2F',
    bgTintClass: 'bg-[#FBF3F4]',
    borderClass: 'border-[#C4838A]',
    textClass: 'text-[#521523]',
  },
  {
    id: 'animado',
    label: 'Animado(a) e Inspirado(a)',
    shortLabel: 'Animado(a)',
    description: 'Dia de muita energia boa, criatividade e vontade de participar.',
    polarity: 'good',
    colorHex: '#B84A62',
    bgTintClass: 'bg-[#FDF4F6]',
    borderClass: 'border-[#DF9AA8]',
    textClass: 'text-[#6B1D2F]',
  },
  {
    id: 'tranquilo',
    label: 'Tranquilo(a) e Bem',
    shortLabel: 'Tranquilo(a)',
    description: 'Um dia leve, consegui acompanhar as aulas e conversar bem.',
    polarity: 'good',
    colorHex: '#2F6B55',
    bgTintClass: 'bg-[#F2F8F5]',
    borderClass: 'border-[#A7CFC0]',
    textClass: 'text-[#1F4A3A]',
  },
  {
    id: 'focado',
    label: 'Focado(a) e Confiante',
    shortLabel: 'Focado(a)',
    description: 'Consegui me concentrar nas tarefas e contribuir com minha equipe.',
    polarity: 'good',
    colorHex: '#3B6978',
    bgTintClass: 'bg-[#F1F7F9]',
    borderClass: 'border-[#9CC2CE]',
    textClass: 'text-[#20424D]',
  },
  {
    id: 'neutro',
    label: 'Neutro ou Pensativo(a)',
    shortLabel: 'Neutro',
    description: 'Dia comum, sem grandes altos ou baixos na convivência.',
    polarity: 'neutral',
    colorHex: '#B7791F',
    bgTintClass: 'bg-[#FDF8EE]',
    borderClass: 'border-[#E9CFA0]',
    textClass: 'text-[#6D4710]',
  },
  {
    id: 'cansado',
    label: 'Cansado(a) ou Sem Energia',
    shortLabel: 'Cansado(a)',
    description: 'Senti cansaço físico ou mental durante a rotina escolar.',
    polarity: 'neutral',
    colorHex: '#8C6D62',
    bgTintClass: 'bg-[#F7F3F1]',
    borderClass: 'border-[#D5C3BC]',
    textClass: 'text-[#4F3B33]',
  },
  {
    id: 'excluido',
    label: 'Excluído(a) ou Triste',
    shortLabel: 'Excluído(a)',
    description: 'Me senti deixado(a) de lado, sem espaço ou desanimado(a).',
    polarity: 'bad',
    colorHex: '#C05621',
    bgTintClass: 'bg-[#FDF3EE]',
    borderClass: 'border-[#E9B99F]',
    textClass: 'text-[#7B341E]',
  },
  {
    id: 'sobrecarregado',
    label: 'Ansioso(a) ou Pressionado(a)',
    shortLabel: 'Pressionado(a)',
    description: 'Dia difícil com pressão, conflitos ou sobrecarga emocional.',
    polarity: 'bad',
    colorHex: '#9B1C1C',
    bgTintClass: 'bg-[#FDF2F2]',
    borderClass: 'border-[#E5A3A3]',
    textClass: 'text-[#7F1D1D]',
  },
];

export const MOOD_MAP: Record<MoodId, MoodDefinition> = MOODS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<MoodId, MoodDefinition>
);

export const MOOD_FACTORS: string[] = [
  'Trabalho em grupo',
  'Recreio e convivência',
  'Apresentação oral',
  'Apoio de colegas',
  'Me senti ouvido(a)',
  'Conflito ou isolamento',
  'Pressão com provas',
  'Incentivo docente',
];

export const ALERT_CATEGORIES: { id: AlertCategory; label: string; helper: string }[] = [
  {
    id: 'exclusao_bullying',
    label: 'Exclusão Social ou Bullying',
    helper: 'Isolamento intencional em grupos, apelidos ofensivos ou intimidação.',
  },
  {
    id: 'racismo',
    label: 'Racismo ou Injúria Racial',
    helper: 'Comentários, piadas ou tratamento desigual por raça, cor ou cabelo.',
  },
  {
    id: 'lgbtfobia',
    label: 'LGBTfobia',
    helper: 'Preconceito ou hostilidade por orientação sexual ou identidade de gênero.',
  },
  {
    id: 'machismo',
    label: 'Machismo ou Assédio',
    helper: 'Desrespeito, comentários invasivos ou silenciamento por gênero.',
  },
  {
    id: 'capacitismo',
    label: 'Capacitismo',
    helper: 'Exclusão ou zombaria contra colegas com deficiência ou neurodivergência.',
  },
  {
    id: 'socioeconomico',
    label: 'Preconceito Socioeconômico ou Regional',
    helper: 'Discriminação por origem, sotaque, moradia ou condição financeira.',
  },
  {
    id: 'outro',
    label: 'Outro Preconceito ou Discriminação',
    helper: 'Qualquer outra violação ao respeito e à convivência escolar.',
  },
];

export const ALERT_LOCATIONS: string[] = [
  'Sala de aula',
  'Pátio / Recreio',
  'Quadra / Educação Física',
  'Corredores / Entrada e Saída',
  'Grupos de WhatsApp / Redes Sociais',
  'Outro espaço da escola',
];

export const ALERT_STATUS_META: Record<
  AlertStatus,
  { label: string; textClass: string; bgClass: string; borderClass: string }
> = {
  recebido: {
    label: 'Recebido pela Gestão',
    textClass: 'text-[#8B1E2B]',
    bgClass: 'bg-[#FDF2F4]',
    borderClass: 'border-[#E6B3BA]',
  },
  em_acolhimento: {
    label: 'Em Acolhimento e Análise',
    textClass: 'text-[#7C4A15]',
    bgClass: 'bg-[#FDF8EE]',
    borderClass: 'border-[#E9CFA0]',
  },
  resolvido: {
    label: 'Encaminhado / Resolvido',
    textClass: 'text-[#1F4A3A]',
    bgClass: 'bg-[#F2F8F5]',
    borderClass: 'border-[#A7CFC0]',
  },
};
