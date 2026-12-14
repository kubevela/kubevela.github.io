---
title: Attaching Sidecar Container
---

The `sidecar` trait allows you to attach a sidecar container to the component.

Use `sidecar` for a container that runs alongside the main one for the pod's life; use [`init-container`](/docs/next/reference/definitions/trait/init-container/) for one that runs to completion first. For all of the trait's parameters, see the [`sidecar` reference](/docs/next/reference/definitions/trait/sidecar/).

## How to use

In this Application, component `log-gen-worker` and sidecar share the data volume that saves the logs.
The sidecar prints the log to stdout.

```yaml
# app.yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: vela-app-with-sidecar
spec:
  components:
    - name: log-gen-worker
      type: worker
      properties:
        image: busybox
        cmd:
          - /bin/sh
          - -c
          - >
            i=0;
            while true;
            do
              echo "$i: $(date)" >> /var/log/date.log;
              i=$((i+1));
              sleep 1;
            done
        volumes:
          - name: varlog
            mountPath: /var/log
            type: emptyDir
      traits:
        - type: sidecar
          properties:
            name: count-log
            image: busybox
            cmd: [ /bin/sh, -c, 'tail -n+1 -f /var/log/date.log']
            volumes:
              - name: varlog
                path: /var/log
```

Deploy this Application.

```shell
vela up -f app.yaml
```

Use `vela ls` to check the application state:


```shell
$ vela ls
APP                 	COMPONENT     	TYPE       	TRAITS 	PHASE  	HEALTHY	STATUS	CREATED-TIME                 
vela-app-with-sidecar	log-gen-worker	worker     	sidecar           	running	healthy	      	2021-08-29 22:07:07 +0800 CST
```

And check the logging output of sidecar. 

```shell
vela logs vela-app-with-sidecar --container count-log
```

<details>
<summary>expected output</summary>

```console
0: Fri Apr 16 11:08:45 UTC 2021
1: Fri Apr 16 11:08:46 UTC 2021
2: Fri Apr 16 11:08:47 UTC 2021
3: Fri Apr 16 11:08:48 UTC 2021
4: Fri Apr 16 11:08:49 UTC 2021
5: Fri Apr 16 11:08:50 UTC 2021
6: Fri Apr 16 11:08:51 UTC 2021
7: Fri Apr 16 11:08:52 UTC 2021
8: Fri Apr 16 11:08:53 UTC 2021
9: Fri Apr 16 11:08:54 UTC 2021 
```

</details>
## Give the sidecar its own ports

From v1.11.1, `ports` declares the ports the sidecar listens on, as `containerPort` (with an optional `name`, `protocol`, which defaults to `TCP`, and `hostPort`). This example runs a metrics exporter beside nginx, declares its port, and puts both ports behind one Service with the `expose` trait. The stock nginx image does not serve `stub_status`, which the exporter reads, so a ConfigMap replaces its default site with one that does:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: web-with-exporter
spec:
  components:
    - name: nginx-status
      type: k8s-objects
      properties:
        objects:
          - apiVersion: v1
            kind: ConfigMap
            metadata:
              name: nginx-status
            data:
              default.conf: |
                server {
                  listen 80;
                  location / {
                    root /usr/share/nginx/html;
                  }
                  location /stub_status {
                    stub_status;
                    allow 127.0.0.1;
                    deny all;
                  }
                }
    - name: web
      type: webservice
      dependsOn: [nginx-status]
      properties:
        image: nginx
        ports:
          - port: 80
        volumeMounts:
          configMap:
            - name: nginx-status
              cmName: nginx-status
              mountPath: /etc/nginx/conf.d
      traits:
        - type: sidecar
          properties:
            name: exporter
            image: nginx/nginx-prometheus-exporter:1.3.0
            args: ["--nginx.scrape-uri=http://localhost:80/stub_status"]
            ports:
              - name: metrics
                containerPort: 9113
            readinessProbe:
              httpGet:
                path: /metrics
                port: 9113
        - type: expose
          properties:
            ports:
              - port: 80
                name: http
              - port: 9113
                name: metrics
```

Declaring a port tells Kubernetes and the people reading the pod what the sidecar serves; it does not make the port reachable from outside the pod. A Service does that: `expose` adds one that selects the component's pods and sends each listed `port` to the same port on them, whichever container listens there. Set `hostPort` only when the sidecar must be reached on the node's own address, since two pods on one node cannot share it.
