FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN chmod +x /app/start.sh

# Os warehouses DuckDB (data/warehouse/, fora do git) entram na imagem pelo
# COPY acima — um COPY separado dos mesmos arquivos duplicaria a camada. Cada
# produto tem a SUA pasta, porque os dois publicam um `final_status.json` e o
# código de cada um procura esse arquivo ao lado do próprio .duckdb:
#   data/warehouse/emendas/    acquario_rs.duckdb           + final_status.json
#   data/warehouse/desastres/  acquario_desastres_rs.duckdb + final_status.json
# Estes testes fazem o build falhar cedo quando qualquer um dos quatro está
# ausente ou vazio, em vez de entregar uma imagem sem a aba Emendas ou sem a
# aba Desastres.
RUN test -s /app/data/warehouse/emendas/acquario_rs.duckdb \
    && test -s /app/data/warehouse/emendas/final_status.json \
    && test -s /app/data/warehouse/desastres/acquario_desastres_rs.duckdb \
    && test -s /app/data/warehouse/desastres/final_status.json

# Compatibilidade: o caminho antigo do warehouse de emendas
# (/app/data/warehouse/acquario_rs.duckdb, configurado em produção) continua
# válido via symlink. O código faz `resolve()` no caminho, então o
# final_status.json é lido de emendas/, ao lado do arquivo real.
RUN ln -s emendas/acquario_rs.duckdb /app/data/warehouse/acquario_rs.duckdb \
    && ln -s emendas/final_status.json /app/data/warehouse/final_status.json

# Caminhos padrão dentro da imagem. Uma variável definida no ambiente do
# serviço (Railway, compose) tem precedência sobre estes valores.
ENV TRANSFEREGOV_DUCKDB_PATH=/app/data/warehouse/emendas/acquario_rs.duckdb \
    DESASTRES_DUCKDB_PATH=/app/data/warehouse/desastres/acquario_desastres_rs.duckdb

EXPOSE 8000
CMD ["/app/start.sh"]

