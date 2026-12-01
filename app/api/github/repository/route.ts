
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const { repoUrl } = await request.json();

    // Validate GitHub repository URL
    const match = repoUrl?.match(
      /^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/?#]+?)(?:\.git)?\/?$/
    );

    if (!match) {
      return NextResponse.json(
        { error: "Invalid GitHub repository URL" },
        { status: 400 }
      );
    }

    const owner = match[1];
    const repo = match[2];

    // Get repository information
    const repoResponse = await fetch(
      `https://api.github.com/repos/${owner}/${repo}`,
      {
        headers: {
          Accept: "application/vnd.github+json",
        },
        cache: "no-store",
      }
    );

    if (!repoResponse.ok) {
      return NextResponse.json(
        { error: "Repository not found or inaccessible" },
        { status: repoResponse.status }
      );
    }

    const repoData = await repoResponse.json();
    const branch = repoData.default_branch;

    // Get repository file tree
    const treeResponse = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
      {
        headers: {
          Accept: "application/vnd.github+json",
        },
        cache: "no-store",
      }
    );

    if (!treeResponse.ok) {
      return NextResponse.json(
        { error: "Unable to fetch repository files" },
        { status: treeResponse.status }
      );
    }

    const treeData = await treeResponse.json();

    if (treeData.truncated) {
      return NextResponse.json(
        { error: "Repository is too large to import completely" },
        { status: 413 }
      );
    }

    // Filter project files
    const ignoredFolders = [
      "node_modules/",
      ".next/",
      "dist/",
      "build/",
      ".git/",
    ];

    const ignoredExtensions = [
      ".png", ".jpg", ".jpeg", ".gif", ".webp",
      ".ico", ".pdf", ".zip", ".mp4", ".mp3",
      ".woff", ".woff2", ".ttf", ".exe",
    ];

    const files = treeData.tree
      .filter((file: any) => {
        if (file.type !== "blob" || file.size > 1024 * 1024) {
          return false;
        }

        if (ignoredFolders.some((folder) =>
          file.path.startsWith(folder)
        )) {
          return false;
        }

        return !ignoredExtensions.some((extension) =>
          file.path.toLowerCase().endsWith(extension)
        );
      })
      .slice(0, 200);

    // Fetch file contents
    const importedFiles: { path: string; content: string }[] = [];

    for (let i = 0; i < files.length; i += 10) {
      const batch = files.slice(i, i + 10);

      const results = await Promise.all(
        batch.map(async (file: any) => {
          const filePath = file.path
            .split("/")
            .map(encodeURIComponent)
            .join("/");

          const encodedBranch = branch
            .split("/")
            .map(encodeURIComponent)
            .join("/");

          const rawUrl =
            `https://raw.githubusercontent.com/${owner}/${repo}/${encodedBranch}/${filePath}`;

          const response = await fetch(rawUrl);

          if (!response.ok) return null;

          return {
            path: file.path,
            content: await response.text(),
          };
        })
      );

      importedFiles.push(
        ...results.filter(
          (file): file is { path: string; content: string } =>
            file !== null
        )
      );
    }

    return NextResponse.json({
      success: true,
      repository: repoData.full_name,
      branch,
      files: importedFiles,
    });
  } catch (error) {
    console.error("GitHub import error:", error);

    return NextResponse.json(
      { error: "Something went wrong while importing repository" },
      { status: 500 }
    );
  }
}
