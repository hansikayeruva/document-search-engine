import type {Metadata} from "next";
import "./globals.css";
export const metadata:Metadata={title:"IndexLab — Intelligent Document Search",description:"Search document collections with an explainable BM25 relevance engine.",icons:{icon:"/favicon.svg"}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
