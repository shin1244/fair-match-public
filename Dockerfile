FROM golang:1.26-alpine@sha256:4d2cf55d41880773be5cf6ad35fbdd53d3555d44e476a7892594482eac973bbe AS build
WORKDIR /src
ENV CGO_ENABLED=0
COPY go.mod go.sum ./
RUN go mod download
COPY matchcore/ ./matchcore/
COPY server/ ./server/
COPY cmd/api/ ./cmd/api/
RUN go test -mod=readonly -trimpath ./cmd/api && \
    go build -mod=readonly -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

FROM scratch
# Firebase and the database are reached over TLS.
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=build /out/api /api
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/api"]
