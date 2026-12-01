FROM node:22-alpine

WORKDIR /app

# 依存関係をインストール (ビルド用: devDependencies 含む)
COPY package*.json ./
RUN npm ci

# ソースコードとスキーマをコピー
COPY tsconfig.json ./
COPY src/ ./src/
COPY docs/ ./docs/

# ビルド
RUN npm run build

# 実行
CMD ["node", "dist/scheduler.js"]
