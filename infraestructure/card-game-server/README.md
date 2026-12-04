# Match server deployment

Helm chart for `packages/server` (Colyseus). Nothing secret or environment-specific is stored in
this repository: registry, domain and kube context are given on the command line, and credentials
live only in a Kubernetes Secret created by hand. The frontend is built by Netlify (`netlify.toml`).

```
chart/
  Chart.yaml, values.yaml   image, service, probes, resources, optional ingress
  config.yaml               non-secret settings → ConfigMap
  templates/                deployment, service, configmap, ingress
```

Where MongoDB and Redis are, and the credentials to reach them, go in the Secret below; the chart
holds no host names. The server runs in its own namespace, `card-game`.

## One-time setup

The game gets its own database users, so its credentials reach nothing but its own data. Run
these yourself; the passwords are typed at a prompt and never stored in a file or shell history.

**MongoDB** — a user that can only read and write the `card-game` database:

```js
// mongosh, connected as an admin
use card-game
db.createUser({ user: 'card-game', pwd: passwordPrompt(), roles: [{ role: 'readWrite', db: 'card-game' }] })
```

**Redis** — an ACL user limited to `card-game:*` keys:

```
ACL SETUSER card-game on >PASSWORD ~card-game:* resetchannels +@all -@admin -@dangerous
```

If your Redis loads its users from a file or a chart value, add the same line there; `ACL SETUSER`
alone does not survive a restart (unless you run `ACL SAVE` with an `aclfile` configured).

**Secret** — in the game's namespace:

```sh
kubectl create namespace card-game
read -rs DB_PW && read -rs REDIS_PW
kubectl -n card-game create secret generic card-game-server-secret \
  --from-literal=DB_URI='mongodb://<mongo-service>:27017/?authSource=card-game&directConnection=true' \
  --from-literal=DB_USERNAME=card-game --from-literal=DB_PASSWORD="$DB_PW" \
  --from-literal=REDIS_HOST=<redis-service> --from-literal=REDIS_PORT=6379 \
  --from-literal=REDIS_USERNAME=card-game --from-literal=REDIS_PASSWORD="$REDIS_PW"
unset DB_PW REDIS_PW
```

## Release

Build and push the image (from the repository root):

```sh
docker build -f packages/server/Dockerfile -t <registry>/card-game-server:<tag> .
docker push <registry>/card-game-server:<tag>
```

Deploy:

```sh
helm upgrade --install card-game-server infraestructure/card-game-server/chart \
  --kube-context <context> -n card-game \
  --set image.repository=<registry>/card-game-server --set image.tag=<tag> \
  --set ingress.enabled=true --set ingress.className=<ingress-class> \
  --set ingress.host=<game-server-domain> \
  --wait --atomic
```

Or with Ansible on the k3s master (`infraestructure/playbook.yml`), which needs a local
`infraestructure/hosts` inventory and `infraestructure/group_vars/` (SSH vault, registry, ingress),
both kept out of git:

```sh
cd infraestructure && ansible-playbook playbook.yml --ask-vault-pass -e image_tag=<tag>
```

Keep one replica: running matches live in the server's memory. A redeploy ends running matches.

## Frontend

Netlify builds `packages/client` on every push. Set `VITE_SERVER_URL=https://<game-server-domain>`
in the Netlify UI. The site is served over https, so the server must be reachable over https/wss:
terminate TLS at the ingress (`--set ingress.tls.enabled=true --set ingress.tls.secretName=...`)
or at the proxy in front of it, with WebSocket upgrades allowed.
