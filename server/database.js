/**
 * Database connection helper for City Pulse.
 *
 * This module creates a reusable MySQL connection pool and exposes:
 * - getConnection(): acquire a pooled connection
 * - query(sql, params): execute parameterized SQL safely
 */
import mysql from 'mysql2/promise';

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: 'cityow',
  database: 'citypulse',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

let pool;

export const getConnection = async () => {
  if (!pool) {
    pool = mysql.createPool(dbConfig);
  }
  return pool.getConnection();
};

export const query = async (sql, params = []) => {
  const connection = await getConnection();
  try {
    const [rows] = await connection.execute(sql, params);
    return rows;
  } finally {
    connection.release();
  }
};

export default pool;