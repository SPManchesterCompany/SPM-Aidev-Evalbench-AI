.PHONY: start test check seed docker-build docker-run

IMAGE_NAME ?= spm-aidev-evalbench
PORT ?= 4000

start:
	node backend/src/server.js

test:
	node tests/run-tests.js

check:
	npm run check

seed:
	node backend/src/seed.js

docker-build:
	docker build -t $(IMAGE_NAME) .

docker-run:
	docker run --rm -p $(PORT):4000 -e PORT=4000 $(IMAGE_NAME)
