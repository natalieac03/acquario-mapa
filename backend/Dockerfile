FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN chmod +x /app/start.sh

# O warehouse DuckDB do Transferegov (data/warehouse/, ~100 MB) está fora do
# git e entra na imagem pelo COPY acima — um COPY separado dos mesmos arquivos
# duplicaria a camada. Este teste faz o build falhar cedo quando a pasta está
# vazia, em vez de entregar uma imagem sem a aba Emendas.
# Em produção: TRANSFEREGOV_DUCKDB_PATH=/app/data/warehouse/acquario_rs.duckdb
RUN test -s /app/data/warehouse/acquario_rs.duckdb \
    && test -s /app/data/warehouse/final_status.json

EXPOSE 8000
CMD ["/app/start.sh"]

