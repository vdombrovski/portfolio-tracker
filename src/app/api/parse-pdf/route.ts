import { NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";
import { parseTradeRepublicPDF } from "@/lib/csv-parsers/trade-republic";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    const buffer = await file.arrayBuffer();
    const result = await extractText(new Uint8Array(buffer));
    const pages = Array.isArray(result.text) ? result.text : [result.text];
    const parsed = parseTradeRepublicPDF(pages);

    return NextResponse.json(parsed);
  } catch (error) {
    console.error("Error parsing PDF:", error);
    return NextResponse.json(
      { error: "Failed to parse PDF" },
      { status: 500 }
    );
  }
}
