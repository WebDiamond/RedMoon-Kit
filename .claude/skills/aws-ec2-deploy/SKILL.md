---
name: aws-ec2-deploy
description: >
  Use this skill whenever the user wants to deploy, build, configure, or
  manage applications on Amazon AWS EC2. Triggers include: "AWS EC2", "Amazon
  EC2", "deploy to AWS", "EC2 instance", "EC2 setup", "EC2 Node.js", "EC2
  React", "EC2 Docker", "AWS security group", "EC2 key pair", "SSH into EC2",
  "EC2 AMI", "AWS IAM role", "Elastic IP", "EC2 Auto Scaling", "AWS Load
  Balancer", "ALB", "EC2 NGINX", "EC2 reverse proxy", "EC2 PM2", "deploy
  Express on AWS", "AWS CodeDeploy", "AWS CodePipeline", "EC2 CI/CD",
  "GitHub Actions AWS deploy", "AWS S3 + CloudFront", "AWS Certificate
  Manager", "SSL on EC2", "EC2 Ubuntu", "EC2 Amazon Linux", "systemd service
  EC2". Also triggers for: setting up NGINX as reverse proxy on EC2,
  configuring HTTPS with Let's Encrypt or ACM, deploying Node.js backends
  or Docker containers to EC2, or any AWS infrastructure provisioning task.
  Always use for any AWS EC2 deployment — even partial questions like
  "how do I SSH into my instance" warrant this skill.
---

# AWS EC2 Deploy Skill

Guida completa per lanciare, configurare e deployare applicazioni
(Node.js, Docker, React/SPA) su **Amazon EC2**, con NGINX, HTTPS,
PM2, CI/CD e best practice di sicurezza.

---

## 1. Avviare un'istanza EC2

### Via AWS Console
1. **EC2 → Launch Instance**
2. **AMI**: Ubuntu 24.04 LTS (consigliato) o Amazon Linux 2023
3. **Instance type**: `t3.micro` (free tier) → `t3.small/medium` per produzione
4. **Key pair**: crea o seleziona una coppia di chiavi `.pem`
5. **Security Group**: vedi sezione 2
6. **Storage**: 20 GB gp3 (più economico di gp2)
7. **User data** (opzionale — script eseguito al primo boot):

```bash
#!/bin/bash
apt-get update -y
apt-get install -y git curl
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs
npm install -g pm2
```

### Via AWS CLI
```bash
aws ec2 run-instances \
  --image-id ami-0c55b159cbfafe1f0 \
  --instance-type t3.small \
  --key-name my-keypair \
  --security-group-ids sg-xxxxxxxx \
  --subnet-id subnet-xxxxxxxx \
  --count 1 \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=my-server}]'
```

---

## 2. Security Groups (Firewall)

| Tipo | Protocollo | Porta | Origine | Scopo |
|---|---|---|---|---|
| SSH | TCP | 22 | Il tuo IP (`x.x.x.x/32`) | Accesso admin |
| HTTP | TCP | 80 | `0.0.0.0/0` | Traffico web |
| HTTPS | TCP | 443 | `0.0.0.0/0` | Traffico sicuro |
| Custom TCP | TCP | 3000 | `10.0.0.0/8` | Node.js (solo interno) |

> ⚠️ **Non esporre mai la porta 3000/8080 direttamente a Internet.**
> Usa NGINX come reverse proxy e lascia Node.js in ascolto solo su localhost.

---

## 3. Connessione SSH all'istanza

```bash
# Imposta permessi corretti sulla chiave
chmod 400 ~/Downloads/my-keypair.pem

# Connessione
ssh -i ~/Downloads/my-keypair.pem ubuntu@<PUBLIC_IP>

# Con alias permanente (~/.ssh/config)
Host my-ec2
  HostName <PUBLIC_IP_OR_ELASTIC_IP>
  User ubuntu
  IdentityFile ~/.ssh/my-keypair.pem
  ServerAliveInterval 60

# Poi: ssh my-ec2
```

---

## 4. Setup server — Ubuntu 24.04

```bash
# Aggiornamento sistema
sudo apt-get update && sudo apt-get upgrade -y

# Node.js 20 (LTS)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Verifica
node --version && npm --version

# PM2 (process manager per Node.js)
sudo npm install -g pm2

# NGINX
sudo apt-get install -y nginx
sudo systemctl enable nginx && sudo systemctl start nginx

# Git
sudo apt-get install -y git

# Certbot (Let's Encrypt)
sudo snap install --classic certbot
sudo ln -s /snap/bin/certbot /usr/bin/certbot
```

---

## 5. Deploy applicazione Node.js / Express

### Clone e setup
```bash
# Crea directory app
sudo mkdir -p /var/www/my-api
sudo chown ubuntu:ubuntu /var/www/my-api

cd /var/www/my-api
git clone https://github.com/mio-utente/my-api.git .

# Installa dipendenze produzione
npm ci --omit=dev

# Crea file .env
nano .env
# Inserisci le variabili d'ambiente
```

### Avvio con PM2
```bash
# Avvia app
pm2 start dist/index.js --name "my-api"

# Oppure con ecosystem file (consigliato)
pm2 start ecosystem.config.js

# Salva configurazione (sopravvive ai reboot)
pm2 save
pm2 startup   # esegui il comando che ti mostra

# Comandi utili PM2
pm2 status
pm2 logs my-api
pm2 restart my-api
pm2 reload my-api    # zero-downtime reload
pm2 stop my-api
```

### `ecosystem.config.js`
```js
module.exports = {
  apps: [{
    name: "my-api",
    script: "dist/index.js",
    instances: "max",          // usa tutti i core disponibili
    exec_mode: "cluster",      // cluster mode per load balancing
    env: {
      NODE_ENV: "production",
      PORT: 3000,
    },
    error_file: "/var/log/pm2/my-api-error.log",
    out_file: "/var/log/pm2/my-api-out.log",
    time: true,
    watch: false,
    max_memory_restart: "512M",
  }],
};
```

---

## 6. NGINX come Reverse Proxy

```bash
sudo nano /etc/nginx/sites-available/my-api
```

```nginx
# /etc/nginx/sites-available/my-api

# Rate limiting
limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;

server {
    listen 80;
    server_name api.myapp.com;

    # Redirect HTTP → HTTPS (dopo aver configurato SSL)
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.myapp.com;

    # SSL (generato da Certbot — non modificare)
    ssl_certificate     /etc/letsencrypt/live/api.myapp.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.myapp.com/privkey.pem;
    include             /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam         /etc/letsencrypt/ssl-dhparams.pem;

    # Security headers
    add_header X-Frame-Options SAMEORIGIN;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # Gzip
    gzip on;
    gzip_types application/json text/plain application/javascript text/css;

    location / {
        limit_req zone=api burst=20 nodelay;

        proxy_pass         http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Upgrade    $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host       $host;
        proxy_set_header X-Real-IP  $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_read_timeout  90s;
        proxy_connect_timeout 90s;
        client_max_body_size 10M;
    }
}
```

```bash
# Abilita il sito
sudo ln -s /etc/nginx/sites-available/my-api /etc/nginx/sites-enabled/

# Rimuovi default se non serve
sudo rm /etc/nginx/sites-enabled/default

# Test configurazione
sudo nginx -t

# Ricarica senza downtime
sudo nginx -s reload
```

---

## 7. NGINX per SPA React (file statici)

```nginx
server {
    listen 80;
    server_name myapp.com www.myapp.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name myapp.com www.myapp.com;

    ssl_certificate     /etc/letsencrypt/live/myapp.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/myapp.com/privkey.pem;
    include             /etc/letsencrypt/options-ssl-nginx.conf;

    root /var/www/my-react-app/dist;
    index index.html;

    # Cache asset con hash (js, css, font)
    location ~* \.(js|css|woff2|png|jpg|svg)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # SPA fallback — tutte le route → index.html
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

---

## 8. HTTPS con Let's Encrypt (Certbot)

```bash
# Ottieni certificato (NGINX deve essere attivo e il dominio puntare all'IP)
sudo certbot --nginx -d myapp.com -d www.myapp.com

# Solo certificato, senza modificare NGINX
sudo certbot certonly --nginx -d api.myapp.com

# Test rinnovo automatico
sudo certbot renew --dry-run

# Il rinnovo è automatico via systemd timer — verificalo con:
systemctl status snap.certbot.renew.timer
```

---

## 9. Elastic IP (IP statico)

```bash
# Via Console: EC2 → Elastic IPs → Allocate → Associate to instance

# Via CLI
aws ec2 allocate-address --domain vpc
aws ec2 associate-address --instance-id i-xxxxxxxx --allocation-id eipalloc-xxxxxxxx
```

> Associa sempre un Elastic IP a istanze di produzione: l'IP pubblico
> di default cambia ad ogni stop/start dell'istanza.

---

## 10. CI/CD con GitHub Actions (SSH deploy)

```yaml
# .github/workflows/deploy.yml
name: Deploy to EC2

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm

      - name: Install & Build
        run: |
          npm ci
          npm run build

      - name: Deploy to EC2 via SSH
        uses: appleboy/ssh-action@v1
        with:
          host:        ${{ secrets.EC2_HOST }}
          username:    ubuntu
          key:         ${{ secrets.EC2_SSH_KEY }}
          script: |
            cd /var/www/my-api
            git pull origin main
            npm ci --omit=dev
            npm run build
            pm2 reload my-api --update-env
```

**GitHub Secrets da configurare:**
- `EC2_HOST` — IP o hostname dell'istanza
- `EC2_SSH_KEY` — contenuto del file `.pem` (chiave privata)

---

## 11. AWS S3 + CloudFront (alternativa per SPA)

Per siti statici (React/Vite) è più economico e scalabile di EC2:

```bash
# Crea bucket S3
aws s3 mb s3://myapp-frontend --region eu-west-1

# Abilita hosting statico
aws s3 website s3://myapp-frontend \
  --index-document index.html \
  --error-document index.html

# Deploy build
npm run build
aws s3 sync dist/ s3://myapp-frontend --delete

# Invalida cache CloudFront dopo deploy
aws cloudfront create-invalidation \
  --distribution-id EXXXXXXXXX \
  --paths "/*"
```

---

## 12. Monitoraggio e log

```bash
# Log applicazione (PM2)
pm2 logs my-api --lines 100
pm2 monit                      # dashboard real-time

# Log NGINX
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log

# Uso risorse sistema
htop
df -h          # spazio disco
free -m        # memoria

# Connessioni di rete
sudo ss -tlnp
```

---

## 13. Troubleshooting comune

| Problema | Soluzione |
|---|---|
| SSH `Permission denied` | `chmod 400 key.pem`, verifica username (`ubuntu` su Ubuntu, `ec2-user` su Amazon Linux) |
| `502 Bad Gateway` NGINX | L'app Node.js non è in ascolto — `pm2 status`, controlla porta |
| Certbot fallisce | Il dominio non punta all'IP EC2 — verifica DNS con `dig` |
| App va in crash loop | `pm2 logs` per vedere l'errore, controlla variabili `.env` |
| Deploy GitHub Actions fallisce | Verifica `EC2_SSH_KEY` (includi `-----BEGIN...` e `-----END...`) |
| Disco pieno | `df -h`, pulizia log: `pm2 flush`, `sudo journalctl --vacuum-size=100M` |
| `ECONNREFUSED` da NGINX | Verifica che `proxy_pass` usi la porta corretta dell'app |

---

## Riferimenti
- EC2 Getting Started: https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/EC2_GetStarted.html
- PM2 docs: https://pm2.keymetrics.io/docs
- NGINX docs: https://nginx.org/en/docs
- Certbot: https://certbot.eff.org
- GitHub Actions SSH: https://github.com/appleboy/ssh-action
- AWS CLI reference: https://awscli.amazonaws.com/v2/documentation/api/latest/index.html
