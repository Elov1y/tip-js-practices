-- Запуск в учебной PostgreSQL после создания схемы и загрузки seed.
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO public.categories (name)
VALUES ('kr5_rollback_example')
RETURNING id, name;

-- Нарушение NOT NULL во второй операции должно прервать транзакцию.
\set ON_ERROR_STOP off
INSERT INTO public.categories (name) VALUES (NULL);
\set transaction_error :SQLSTATE
\set ON_ERROR_STOP on
ROLLBACK;
\echo Expected SQLSTATE 23502. Actual SQLSTATE: :transaction_error

SELECT count(*) AS retained_rows
FROM public.categories
WHERE name = 'kr5_rollback_example';
