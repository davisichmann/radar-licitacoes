import type pg from 'pg';

/**
 * Qualquer coisa que execute SQL: o Pool (uso normal) ou um Client dentro de
 * uma transação (nos testes). As funções de acesso a dados recebem este tipo,
 * e não o Pool, para funcionarem nos dois casos.
 */
export type Queryable = Pick<pg.ClientBase, 'query'>;
