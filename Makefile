# ChainWork. Run `make help` for targets.
SHELL := /bin/bash
ANVIL_DEPLOYER := 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
# anvil's public dev accounts #1-#3, used as demo agents on a local chain only
ANVIL_AGENTS := AGENT_KEY_A=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d \
	AGENT_KEY_B=0x5de4111afa1a4b94908f83536e1ad4c6a10d02a71aa2e2ba4fc0b1b1a8a7fa67 \
	AGENT_KEY_C=0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6

.PHONY: help install build test coverage anvil deploy-local deploy-aevum abi dev

help:
	@grep -E '^[a-z-]+:.*?## ' $(MAKEFILE_LIST) | awk -F':.*?## ' '{printf "  %-14s %s\n", $$1, $$2}'

install: ## Fetch Solidity libs and JS packages
	git submodule update --init --recursive
	cd web && npm ci

build: ## Compile contracts and refresh the web app's ABIs
	cd contracts && forge build
	cd web && npm run sync-abi

test: ## Run the contract test suite
	cd contracts && forge test -vv

coverage: ## Contract coverage summary
	cd contracts && forge coverage --report summary

anvil: ## Local chain on :8545
	anvil --port 8545

deploy-local: ## Deploy MockUSD8 + registry + escrow to anvil, onboard demo agents
	cd contracts && $(ANVIL_AGENTS) forge script script/Deploy.s.sol \
		--rpc-url http://127.0.0.1:8545 --broadcast --private-key $(ANVIL_DEPLOYER)

deploy-aevum: ## Deploy to Aevum testnet. Needs ACCOUNT=<cast keystore> and AGENT_KEY_A/B/C in the env
	@test -n "$(ACCOUNT)" || (echo "Set ACCOUNT=<keystore name>, see README"; exit 1)
	cd contracts && forge script script/Deploy.s.sol --rpc-url aevum --account $(ACCOUNT) --broadcast --slow

dev: ## Web app on :3000
	cd web && npm run dev
