# ✦ Relic Vault — HSR

Analisador e ranqueador de relíquias do **Honkai: Star Rail**.  
Stack: HTML + CSS + JS puro servido via **Nginx** em container Docker.

---

## 📁 Estrutura

```
relic-vault/
├── index.html        # Interface principal
├── style.css         # Estilos
├── app.js            # Lógica da aplicação
├── nginx.conf        # Configuração do Nginx
├── Dockerfile        # Imagem Docker
├── docker-compose.yml
└── README.md
```

---

## 🚀 Deploy

### Pré-requisitos

- Docker ≥ 20.10
- Docker Compose ≥ 2.0

### 1. Subir com Docker Compose (recomendado)

```bash
# Na pasta do projeto:
docker compose up -d --build
```

O app ficará disponível em `http://<IP-DO-SERVIDOR>:80`

### 2. Subir apenas com Docker

```bash
# Build da imagem
docker build -t relic-vault .

# Rodar expondo no IP do host (porta 80)
docker run -d \
  --name relic-vault \
  --restart unless-stopped \
  --network host \
  relic-vault
```

### 3. Usar uma porta diferente (ex: 8080)

Edite o `docker-compose.yml`, comente o `network_mode: host` e descomente `ports`:

```yaml
services:
  relic-vault:
    build: .
    container_name: relic-vault
    restart: unless-stopped
    ports:
      - "8080:80"
```

Ou via `docker run`:

```bash
docker run -d \
  --name relic-vault \
  --restart unless-stopped \
  -p 8080:80 \
  relic-vault
```

---

## 🔧 Comandos úteis

```bash
# Ver logs
docker compose logs -f

# Parar
docker compose down

# Rebuild após mudanças
docker compose up -d --build

# Ver status
docker compose ps
```

---

## 📦 Como usar

1. Acesse `http://<IP>` no navegador
2. Na aba **Importar**, carregue o arquivo `archive_output_*.json` exportado do HSR
3. Use o **Ranqueador** para selecionar substats e conjuntos desejados
4. Os dados ficam salvos no `localStorage` do navegador

---

## 🗂️ Formatos de arquivo suportados

| Formato | Descrição |
|---------|-----------|
| `archive_output_*.json` | Exportação direta do HSR |
| `relic-vault-*.json` | Backup exportado pelo próprio Vault |

---

## 🔒 Notas de segurança

- O app roda 100% no lado do cliente (sem backend)
- Nenhum dado é enviado para servidores externos
- Os dados ficam apenas no `localStorage` do navegador do usuário
