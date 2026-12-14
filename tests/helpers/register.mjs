// Loaded with: node --import ./tests/helpers/register.mjs --test <files>

import { register } from "node:module";

register("./loader.mjs", import.meta.url);