import config from "./config";
import Game from "./scenes/Game";
import { GameOver } from "./scenes/GameOver";
import { HUD } from "./scenes/HUD";
import { InventoryMenu } from "./scenes/InventoryMenu";
import { MainMenu } from "./scenes/MainMenu";
import { Preloader } from "./scenes/Preloader";
import * as Phaser from "phaser";

const StartGame = (parent: string | undefined) => {
  const conf = config([Preloader, MainMenu, Game, HUD, InventoryMenu, GameOver]);
  return new Phaser.Game({
    ...conf,
    parent: parent ? parent : conf.parent,
  });
};

export default StartGame;
