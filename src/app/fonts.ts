import { Atkinson_Hyperlegible_Next } from "next/font/google";

const body = Atkinson_Hyperlegible_Next({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });

export const fontClasses = body.variable;
