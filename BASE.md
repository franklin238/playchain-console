# Running PlayChain on Base too

PlayChain's home is Robinhood Chain. This branch (`base-support`) adds **Base as a second, optional network**. While Base isn't configured, the site looks and works exactly as before. Once Base is configured, the wallet menu shows a **Network** switch (Robinhood / Base), and everything follows the chosen network: contracts, token name, explorer links, faucets and wording.

## What you decide first

1. **Testnet or mainnet?** Start with **Base Sepolia** (free test money); move to **Base** mainnet later.
2. **The vote token on Base.** Every vote burns at least 20% (enforced by the contract), so it **must be a token that makes sense to burn**: a community token, a bridged $WIF, or a PlayChain token. **Never a stablecoin** (burning USDC destroys real dollars).
   - On Base Sepolia, the deploy script creates a **test token** with a public faucet, like tWIF on Robinhood Chain Testnet.
3. **The tip stablecoin on Base:** **USDC** (Circle). Verified onchain on 22 Nov 2026:
   - Base Sepolia (84532): `0x036CbD53842c5426634e7929541eC2318f3dCF7e` (USDC, 6 decimals)
   - Base mainnet (8453): `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` (USDC, 6 decimals)

## Turning on Base Sepolia (testnet)

1. **Gas:** get Base Sepolia ETH for the deploy wallet from a faucet listed at https://docs.base.org/base-chain/tools/network-faucets.
2. **Deploy everything in one run:** test token, arcade, tips with USDC, the four listings and the opening votes. You type the wallet password when asked.
   ```bash
   cd contracts
   SITE_URL=https://playchain-console.vercel.app \
   USDG=0x036CbD53842c5426634e7929541eC2318f3dCF7e \
   forge script script/DeployTestnet.s.sol --rpc-url https://sepolia.base.org --account playchain-testnet --broadcast --slow
   ```
   (`USDG` is just the script's name for the tip stablecoin; here it's USDC.)
3. **Verify the contracts** on https://sepolia.basescan.org (forge verify-contract with `--chain-id 84532`).
4. **Add the addresses** to `web/.env.production` and `web/.env.development`:
   ```
   VITE_BASE_NETWORK=base-sepolia
   VITE_BASE_ARCADE_ADDRESS=0x...        # PlayChainArcade on Base Sepolia
   VITE_BASE_TOKEN_ADDRESS=0x...         # the vote token (TestWIF on Base Sepolia)
   VITE_BASE_TOKEN_SYMBOL=WIF            # its symbol as shown on the site
   VITE_BASE_DEPLOY_BLOCK=12345678       # the block the arcade was deployed in
   VITE_BASE_TIPS_ADDRESS=0x...          # PlayChainTips on Base Sepolia
   VITE_BASE_TIP_TOKEN_ADDRESS=0x036CbD53842c5426634e7929541eC2318f3dCF7e
   VITE_BASE_TIP_SYMBOL=USDC
   VITE_BASE_TIP_ISSUER=Circle
   ```
5. **Merge and push:** merge this branch into `main` and push. Vercel redeploys, and the Network switch appears in the wallet menu.

## Turning on Base mainnet

Same idea, with real money:
1. Have ETH on Base for gas, and enough of the vote token for the listing fees (4 games × the listing fee, all burned).
2. Create a mainnet deployer wallet with `cast wallet new` or `cast wallet import --interactive` (you type the password; never share it).
3. Deploy, all with `--rpc-url https://mainnet.base.org --account <your mainnet wallet> --broadcast`:
   - `script/Deploy.s.sol` with `WIF=<vote token>`, `TREASURY`, `LISTING_FEE`, `MIN_VOTE`;
   - `script/DeployTips.s.sol` with `ARCADE`, `STABLE=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`, `TREASURY`;
   - `script/ListDemoGames.s.sol` with `ARCADE`, `SITE_URL`.
4. Verify on https://basescan.org.
5. Set `VITE_BASE_NETWORK=base` and the mainnet addresses in `web/.env.production`, then merge and push.

## How it works in the code

- `web/src/config/networks.ts` lists the networks. Robinhood Chain is primary; Base is added only when `VITE_BASE_ARCADE_ADDRESS` and `VITE_BASE_TOKEN_ADDRESS` are set.
- The player's choice is remembered in the browser (`pc.network`). Switching reloads the page so every read uses the new chain.
- `consoleConfig` takes its chain values from the active network, so the rest of the site didn't need to know about Base.
- Token and tip names come from `SYM` / `TICKER` (`web/src/web3/tokens.ts`) and `consoleConfig.tipSymbol`. They read "WIF" and "USDG" on Robinhood Chain, exactly as before.
- Votes, races and the Spotlight are **separate per chain**. The contracts are the same Solidity code on both.

## What you tell Claude

"Turn on Base for PlayChain." Then answer: testnet or mainnet, which vote token, and be ready to type the wallet password for the deploy.
