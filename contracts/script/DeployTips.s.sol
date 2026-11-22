// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {PlayChainTips} from "../src/PlayChainTips.sol";

/// @notice Deploys PlayChainTips next to an existing PlayChainArcade, on any chain (Robinhood Chain,
///         Base, ...). Used for mainnet launches; DeployTestnet.s.sol already deploys tips on testnets.
///   ARCADE    the PlayChainArcade address on this chain
///   STABLE    the tip stablecoin (USDG on Robinhood Chain, USDC on Base)
///   TREASURY  receives the treasury share (10% by default, capped at 20% onchain)
///   MIN_TIP   smallest tip in the stablecoin's base units, default 1_000_000 (1.00 for 6-decimal coins)
contract DeployTips is Script {
    function run() external returns (PlayChainTips tips) {
        address arcade = vm.envAddress("ARCADE");
        address stable = vm.envAddress("STABLE");
        address treasury = vm.envAddress("TREASURY");
        uint256 minTip = vm.envOr("MIN_TIP", uint256(1_000_000));

        vm.startBroadcast();
        tips = new PlayChainTips(arcade, stable, treasury, minTip);
        vm.stopBroadcast();

        console2.log("PlayChainTips:", address(tips));
        console2.log("Chain id:", block.chainid);
    }
}
