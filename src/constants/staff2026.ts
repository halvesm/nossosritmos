export interface OfficialStaffMember {
  number: number;
  name: string;
  shortAliases?: string[];
  defaultRole: 'teacher' | 'support' | 'management';
  defaultSubject: string;
  defaultDtTurma?: string;
}

export const SUPPORT_LEAD_NAME = 'Milca Verônica Gonçalves Ferreira';
export const SUPPORT_INSTITUTIONAL_NAME = 'Rede de Apoio Escolar · EEEP Adriano Nobre';
export const SUPPORT_DEFAULT_EMAIL = 'Milca.ferreira@prof.ce.gov.br';

// Professores e disciplinas extraídos do Horário Escolar (PDF) + servidores oficiais 2026
export const OFFICIAL_STAFF_2026: OfficialStaffMember[] = [
  {
    number: 1,
    name: 'Alberto Neto Mota Silva',
    shortAliases: ['alberto'],
    defaultRole: 'teacher',
    defaultSubject: 'TGA, Legislação Empresarial, Rotinas Adm., Contabilidade de Custos, G.D.P',
  },
  {
    number: 2,
    name: 'Antonia Simone Forte Oliveira',
    shortAliases: ['simone'],
    defaultRole: 'teacher',
    defaultSubject: 'Filosofia, Formação Cidadã',
    defaultDtTurma: '3º C',
  },
  {
    number: 3,
    name: 'Antonia Wiliana Ferreira Alves',
    shortAliases: ['wiliana'],
    defaultRole: 'teacher',
    defaultSubject: '',
  },
  {
    number: 4,
    name: 'Antonio Valdene Vieira Pontes',
    shortAliases: ['valdene', 'vald'],
    defaultRole: 'teacher',
    defaultSubject: 'Inglês, Inglês Técnico, Formação Cidadã',
    defaultDtTurma: '2º A',
  },
  {
    number: 5,
    name: 'Daiara Marques dos Santos',
    shortAliases: ['daiara'],
    defaultRole: 'teacher',
    defaultSubject: '',
  },
  {
    number: 6,
    name: 'Deyna Vieira de Almeida',
    shortAliases: ['deyna'],
    defaultRole: 'teacher',
    defaultSubject: 'Contabilidade Geral, Contabilidade Societária, Contabilidade Gerencial, Introdução ao Curso',
  },
  {
    number: 7,
    name: 'Francisca Cristiovia Almeida',
    shortAliases: ['cristiovia'],
    defaultRole: 'teacher',
    defaultSubject: '',
  },
  {
    number: 8,
    name: 'Francisca Lavinia Sousa Silva',
    shortAliases: ['lavinia'],
    defaultRole: 'teacher',
    defaultSubject: 'Sociologia, Mundo do Trabalho, Formação Cidadã',
    defaultDtTurma: '2º B',
  },
  {
    number: 9,
    name: 'Francisco Aristides Ximenes de Paulo',
    shortAliases: ['aristides'],
    defaultRole: 'teacher',
    defaultSubject: 'História',
  },
  {
    number: 10,
    name: 'Francisco Mateus de Sousa Feitosa',
    shortAliases: ['mateus'],
    defaultRole: 'teacher',
    defaultSubject: '',
  },
  {
    number: 11,
    name: 'Francisco Roger Gomes Braga',
    shortAliases: ['roger'],
    defaultRole: 'teacher',
    defaultSubject: 'Matemática, Projeto Interdisciplinar',
  },
  {
    number: 12,
    name: 'Francisco Wilker Mesquita Teixeira',
    shortAliases: ['wilker'],
    defaultRole: 'teacher',
    defaultSubject: 'Educação Física, Mundo do Trabalho, Formação Cidadã',
    defaultDtTurma: '3º D',
  },
  {
    number: 13,
    name: 'Isabel Selma Carneiro de Mesquita',
    shortAliases: ['selma'],
    defaultRole: 'teacher',
    defaultSubject: 'Arte, Projeto de Vida',
  },
  {
    number: 14,
    name: 'Jerry Lucas Viana Mota',
    shortAliases: ['lucas'],
    defaultRole: 'teacher',
    defaultSubject: 'Cuidados Clínicos, Urgência e Emergência',
  },
  {
    number: 15,
    name: 'Jessica Patricia Teles Brandao',
    shortAliases: ['jessica', 'jessica teles'],
    defaultRole: 'teacher',
    defaultSubject: 'Biossegurança, Atenção Domiciliar',
  },
  {
    number: 16,
    name: 'Joao Pedro Brito Pereira',
    shortAliases: ['joao pedro'],
    defaultRole: 'teacher',
    defaultSubject: 'HTML, Lógica de Programação, Design Gráfico, Manutenção de Computadores, Gestão de Startups',
  },
  {
    number: 17,
    name: 'João Pedro Pereira de Sousa',
    shortAliases: ['joao pedro'],
    defaultRole: 'teacher',
    defaultSubject: 'Administração Geral, Noções de Direito, Contabilidade de Custos',
  },
  {
    number: 18,
    name: 'José André Moura Santos',
    shortAliases: ['andre'],
    defaultRole: 'teacher',
    defaultSubject: 'Matemática, Educação Digital, Projeto Interdisciplinar',
  },
  {
    number: 19,
    name: 'Jose Clairto Rocha Ferreira',
    shortAliases: ['clairto'],
    defaultRole: 'teacher',
    defaultSubject: '',
  },
  {
    number: 20,
    name: 'Lidiane Teixeira Bastos',
    shortAliases: ['lidiane'],
    defaultRole: 'teacher',
    defaultSubject: '',
  },
  {
    number: 21,
    name: 'Ligia Vitoria Moreira Pinheiro',
    shortAliases: ['ligia'],
    defaultRole: 'teacher',
    defaultSubject: 'Biologia, Formação Cidadã',
    defaultDtTurma: '1º C',
  },
  {
    number: 22,
    name: 'Luciana Teixeira Brandao',
    shortAliases: ['luciana'],
    defaultRole: 'teacher',
    defaultSubject: '',
  },
  {
    number: 23,
    name: 'Luciane Teixeira Bastos',
    shortAliases: ['luciane'],
    defaultRole: 'teacher',
    defaultSubject: 'Português, Redação, Formação Cidadã',
  },
  {
    number: 24,
    name: 'Marcio dos Santos David',
    shortAliases: ['marcio'],
    defaultRole: 'teacher',
    defaultSubject: 'Formação Cidadã, Projeto Interdisciplinar',
    defaultDtTurma: '1º A',
  },
  {
    number: 25,
    name: 'Marcos Weyne Gomes Rocha Matos',
    shortAliases: ['marcos'],
    defaultRole: 'teacher',
    defaultSubject: 'Física',
  },
  {
    number: 26,
    name: 'Maria de Lourdes Eufrasio Lima',
    shortAliases: ['lourdes'],
    defaultRole: 'teacher',
    defaultSubject: 'Química',
  },
  {
    number: 27,
    name: 'Maria do Socorro de Sousa Rodrigues',
    shortAliases: ['socorro'],
    defaultRole: 'teacher',
    defaultSubject: 'Espanhol, Empreendedorismo, Formação Cidadã',
    defaultDtTurma: '3º A',
  },
  {
    number: 28,
    name: 'Marilia Sales de Almeida',
    shortAliases: ['marilia'],
    defaultRole: 'teacher',
    defaultSubject: 'Marketing, Logística, Gestão de Vendas, Gestão de Startups',
  },
  {
    number: 29,
    name: 'Milca Verônica Gonçalves Ferreira',
    shortAliases: ['milca', 'milka'],
    defaultRole: 'support',
    defaultSubject: 'Rede de Apoio',
  },
  {
    number: 30,
    name: 'Moryel Monte de Sousa',
    shortAliases: ['moryel'],
    defaultRole: 'teacher',
    defaultSubject: '',
  },
  {
    number: 31,
    name: 'Mosely Jober Melo Bernardo',
    shortAliases: ['jober'],
    defaultRole: 'teacher',
    defaultSubject: 'Redes de Computadores, Banco de Dados, Gerência de Conteúdo, Planejamento de Carreira',
  },
  {
    number: 32,
    name: 'Nayra Michele Bastos Mesquita',
    shortAliases: ['nayra'],
    defaultRole: 'teacher',
    defaultSubject: 'Geografia, Formação Cidadã',
    defaultDtTurma: '3º B',
  },
  {
    number: 33,
    name: 'Rozeilde Avila Leandro',
    shortAliases: ['rose', 'rozeilde'],
    defaultRole: 'teacher',
    defaultSubject: 'Português, Redação, Formação Cidadã',
    defaultDtTurma: '1º D',
  },
  {
    number: 34,
    name: 'Sarah Mesquita Araujo Braga',
    shortAliases: ['sarah'],
    defaultRole: 'teacher',
    defaultSubject: 'Anatomia, Biossegurança',
  },
  {
    number: 35,
    name: 'Victor Hugo Barbosa Cipriano',
    shortAliases: ['victor hugo', 'victor'],
    defaultRole: 'teacher',
    defaultSubject: 'Informática Básica, Educação Digital',
  },
  {
    number: 36,
    name: 'Waldones da Cruz Soares',
    shortAliases: ['waldones'],
    defaultRole: 'teacher',
    defaultSubject: 'Matemática, Educação Digital, Formação Cidadã',
    defaultDtTurma: '2º C',
  },
  {
    number: 37,
    name: 'Iara',
    shortAliases: ['iara'],
    defaultRole: 'teacher',
    defaultSubject: 'Português, Redação, Formação Cidadã',
    defaultDtTurma: '1º B',
  },
  {
    number: 38,
    name: 'Horácio Alves Moura',
    shortAliases: ['horacio', 'horacio alves', 'horacio moura'],
    defaultRole: 'teacher',
    defaultSubject: 'Educação Digital, Projeto Interdisciplinar',
    defaultDtTurma: '2º D',
  },
  {
    number: 39,
    name: 'Jéssica M.',
    shortAliases: ['jessica m'],
    defaultRole: 'teacher',
    defaultSubject: 'Saúde Coletiva, Farmacologia',
  },
];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findOfficialStaffByName(name: string): OfficialStaffMember | undefined {
  const norm = normalizeText(name).replace(/^prof\s+/, '');
  if (!norm || norm.length < 3) return undefined;

  const exact = OFFICIAL_STAFF_2026.find((s) => normalizeText(s.name) === norm);
  if (exact) return exact;

  const byTokens = OFFICIAL_STAFF_2026.find((s) => {
    const sNorm = normalizeText(s.name);
    if (sNorm.includes(norm) || norm.includes(sNorm)) return true;
    const tokens = norm.split(' ').filter((t) => t.length >= 3);
    if (tokens.length >= 2) {
      return tokens.every((t) => sNorm.includes(t));
    }
    return false;
  });
  if (byTokens) return byTokens;

  return OFFICIAL_STAFF_2026.find((s) =>
    (s.shortAliases || []).some((alias) => norm === alias || norm.split(' ').includes(alias))
  );
}
