export interface OfficialStaffMember {
  number: number;
  name: string;
  defaultRole: 'teacher' | 'support' | 'management';
  defaultSubject: string;
}

export const SUPPORT_LEAD_NAME = 'Milca Verônica Gonçalves Ferreira';
export const SUPPORT_INSTITUTIONAL_NAME = 'Rede de Apoio Escolar · EEEP Adriano Nobre';
export const SUPPORT_DEFAULT_EMAIL = 'Milca.ferreira@prof.ce.gov.br';

// Relação oficial de servidores da EEEP Adriano Nobre (Jornada Pedagógica 2026)
export const OFFICIAL_STAFF_2026: OfficialStaffMember[] = [
  { number: 1, name: 'Alberto Neto Mota Silva', defaultRole: 'teacher', defaultSubject: '' },
  { number: 2, name: 'Antonia Simone Forte Oliveira', defaultRole: 'teacher', defaultSubject: '' },
  { number: 3, name: 'Antonia Wiliana Ferreira Alves', defaultRole: 'teacher', defaultSubject: '' },
  { number: 4, name: 'Antonio Valdene Vieira Pontes', defaultRole: 'teacher', defaultSubject: '' },
  { number: 5, name: 'Daiara Marques dos Santos', defaultRole: 'teacher', defaultSubject: '' },
  { number: 6, name: 'Deyna Vieira de Almeida', defaultRole: 'teacher', defaultSubject: '' },
  { number: 7, name: 'Francisca Cristiovia Almeida', defaultRole: 'teacher', defaultSubject: '' },
  { number: 8, name: 'Francisca Lavinia Sousa Silva', defaultRole: 'teacher', defaultSubject: '' },
  { number: 9, name: 'Francisco Aristides Ximenes de Paulo', defaultRole: 'teacher', defaultSubject: '' },
  { number: 10, name: 'Francisco Mateus de Sousa Feitosa', defaultRole: 'teacher', defaultSubject: '' },
  { number: 11, name: 'Francisco Roger Gomes Braga', defaultRole: 'teacher', defaultSubject: '' },
  { number: 12, name: 'Francisco Wilker Mesquita Teixeira', defaultRole: 'teacher', defaultSubject: '' },
  { number: 13, name: 'Isabel Selma Carneiro de Mesquita', defaultRole: 'teacher', defaultSubject: '' },
  { number: 14, name: 'Jerry Lucas Viana Mota', defaultRole: 'teacher', defaultSubject: '' },
  { number: 15, name: 'Jessica Patricia Teles Brandao', defaultRole: 'teacher', defaultSubject: '' },
  { number: 16, name: 'Joao Pedro Brito Pereira', defaultRole: 'teacher', defaultSubject: '' },
  { number: 17, name: 'João Pedro Pereira de Sousa', defaultRole: 'teacher', defaultSubject: '' },
  { number: 18, name: 'José André Moura Santos', defaultRole: 'teacher', defaultSubject: '' },
  { number: 19, name: 'Jose Clairto Rocha Ferreira', defaultRole: 'teacher', defaultSubject: '' },
  { number: 20, name: 'Lidiane Teixeira Bastos', defaultRole: 'teacher', defaultSubject: '' },
  { number: 21, name: 'Ligia Vitoria Moreira Pinheiro', defaultRole: 'teacher', defaultSubject: '' },
  { number: 22, name: 'Luciana Teixeira Brandao', defaultRole: 'teacher', defaultSubject: '' },
  { number: 23, name: 'Luciane Teixeira Bastos', defaultRole: 'teacher', defaultSubject: '' },
  { number: 24, name: 'Marcio dos Santos David', defaultRole: 'teacher', defaultSubject: '' },
  { number: 25, name: 'Marcos Weyne Gomes Rocha Matos', defaultRole: 'teacher', defaultSubject: '' },
  { number: 26, name: 'Maria de Lourdes Eufrasio Lima', defaultRole: 'teacher', defaultSubject: '' },
  { number: 27, name: 'Maria do Socorro de Sousa Rodrigues', defaultRole: 'teacher', defaultSubject: '' },
  { number: 28, name: 'Marilia Sales de Almeida', defaultRole: 'teacher', defaultSubject: '' },
  {
    number: 29,
    name: 'Milca Verônica Gonçalves Ferreira',
    defaultRole: 'support',
    defaultSubject: 'Rede de Apoio',
  },
  { number: 30, name: 'Moryel Monte de Sousa', defaultRole: 'teacher', defaultSubject: '' },
  { number: 31, name: 'Mosely Jober Melo Bernardo', defaultRole: 'teacher', defaultSubject: '' },
  { number: 32, name: 'Nayra Michele Bastos Mesquita', defaultRole: 'teacher', defaultSubject: '' },
  { number: 33, name: 'Rozeilde Avila Leandro', defaultRole: 'teacher', defaultSubject: '' },
  { number: 34, name: 'Sarah Mesquita Araujo Braga', defaultRole: 'teacher', defaultSubject: '' },
  { number: 35, name: 'Victor Hugo Barbosa Cipriano', defaultRole: 'teacher', defaultSubject: '' },
  { number: 36, name: 'Waldones da Cruz Soares', defaultRole: 'teacher', defaultSubject: '' },
];
