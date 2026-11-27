
import { NextResponse } from "next/server";
import { chromium, type Page } from "playwright";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const MAX_URL_LENGTH = 2048;
const MAX_LINKS_TO_EXPLORE = 3;
const MAX_TEXT_LENGTH = 12000;
const PAGE_TIMEOUT = 15000;
const MAX_TOTAL_PAGES = 4;
const SCREENSHOT_QUALITY = 45;

type PageLink = {
  text: string;
  href: string;
};

type BrowserPageEvidence = {
  url: string;
  title: string;
  headings: string[];
  visibleText: string;
  buttons: string[];
  links: PageLink[];
  forms: unknown[];
  screenshot: string;
};

type InteractionEvidence = {
  action: string;
  sourceUrl: string;
  targetUrl: string;
  resultingUrl: string;
  navigationOccurred: boolean;
  status: "success" | "no-navigation" | "failed" | "blocked";
  screenshot?: string;
  message: string;
};

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);

  if (
    parts.length !== 4 ||
    parts.some(
      (part) =>
        !Number.isInteger(part) || part < 0 || part > 255
    )
  ) {
    return true;
  }

  const [a, b] = parts;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0)
  );
}

function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();

  if (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb") ||
    normalized.startsWith("ff")
  ) {
    return true;
  }

  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice(7);

    if (isIP(mapped) === 4) {
      return isPrivateIPv4(mapped);
    }
  }

  return false;
}

function isPublicIP(ip: string): boolean {
  const version = isIP(ip);

  if (version === 4) {
    return !isPrivateIPv4(ip);
  }

  if (version === 6) {
    return !isPrivateIPv6(ip);
  }

  return false;
}

async function validatePublicHost(
  hostname: string
): Promise<boolean> {
  const host = hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "");

  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return false;
  }

  const version = isIP(host);

  if (version) {
    return isPublicIP(host);
  }

  try {
    const addresses = await lookup(host, {
      all: true,
      verbatim: true,
    });

    return (
      addresses.length > 0 &&
      addresses.every((entry) =>
        isPublicIP(entry.address)
      )
    );
  } catch {
    return false;
  }
}

async function validateWebsiteUrl(
  value: unknown
): Promise<URL | null> {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > MAX_URL_LENGTH
  ) {
    return null;
  }

  try {
    const url = new URL(value.trim());

    if (
      url.protocol !== "http:" &&
      url.protocol !== "https:"
    ) {
      return null;
    }

    if (url.username || url.password) {
      return null;
    }

    if (!(await validatePublicHost(url.hostname))) {
      return null;
    }

    return url;
  } catch {
    return null;
  }
}

function isUnsafeNavigation(
  text: string,
  href: string
): boolean {
  const combined = `${text} ${href}`.toLowerCase();

  const blockedTerms = [
    "logout",
    "log-out",
    "signout",
    "sign-out",
    "delete",
    "remove-account",
    "unsubscribe",
    "checkout",
    "purchase",
    "buy-now",
    "payment",
    "billing",
    "transfer",
    "withdraw",
    "cancel-subscription",
    "reset-password",
    "change-password",
    "confirm-order",
    "place-order",
  ];

  return blockedTerms.some((term) =>
    combined.includes(term)
  );
}

async function extractPageEvidence(
  page: Page
): Promise<Omit<BrowserPageEvidence, "screenshot">> {
  return page.evaluate((maxTextLength) => {
    const visible = (element: Element): boolean => {
      const htmlElement = element as HTMLElement;
      const style = window.getComputedStyle(htmlElement);
      const rect = htmlElement.getBoundingClientRect();

      return (
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        Number(style.opacity) !== 0 &&
        rect.width > 0 &&
        rect.height > 0
      );
    };

    const headings = Array.from(
      document.querySelectorAll("h1, h2, h3")
    )
      .filter(visible)
      .map(
        (element) => element.textContent?.trim() || ""
      )
      .filter(Boolean)
      .slice(0, 30);

    const buttons = Array.from(
      document.querySelectorAll(
        'button, input[type="button"], input[type="submit"], [role="button"]'
      )
    )
      .filter(visible)
      .map((element) => {
        const input = element as HTMLInputElement;

        return (
          element.textContent?.trim() ||
          input.value ||
          element.getAttribute("aria-label") ||
          ""
        );
      })
      .filter(Boolean)
      .slice(0, 40);

    const allLinks = Array.from(
      document.querySelectorAll("a[href]")
    )
      .filter(visible)
      .map((element) => {
        const anchor = element as HTMLAnchorElement;

        return {
          text:
            anchor.innerText?.trim() ||
            anchor.getAttribute("aria-label") ||
            "",
          href: anchor.href,
          sameOrigin:
            new URL(anchor.href, window.location.href).origin ===
            window.location.origin,
        };
      })
      .filter((link) => Boolean(link.href));

    // Prioritise internal links instead of allowing external
    // links to fill the entire extraction limit.
    const links = [
      ...allLinks.filter((link) => link.sameOrigin),
      ...allLinks.filter((link) => !link.sameOrigin),
    ]
      .slice(0, 60)
      .map(({ text, href }) => ({ text, href }));

    const forms = Array.from(
      document.querySelectorAll("form")
    )
      .filter(visible)
      .slice(0, 15)
      .map((form) => ({
        action: form.getAttribute("action") || "",
        method: (
          form.getAttribute("method") || "GET"
        ).toUpperCase(),
        fields: Array.from(
          form.querySelectorAll(
            "input, select, textarea, button"
          )
        )
          .filter(visible)
          .slice(0, 20)
          .map((field) => {
            const input = field as HTMLInputElement;

            return {
              tag: field.tagName.toLowerCase(),
              type: input.type || "",
              name: input.name || "",
              placeholder: input.placeholder || "",
              label:
                field.getAttribute("aria-label") ||
                input.labels?.[0]?.textContent?.trim() ||
                "",
            };
          }),
      }));

    const main =
      document.querySelector("main") ||
      document.querySelector('[role="main"]') ||
      document.body;

    const visibleText = (main.innerText || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxTextLength);

    return {
      url: window.location.href,
      title: document.title,
      headings,
      visibleText,
      buttons,
      links,
      forms,
    };
  }, MAX_TEXT_LENGTH);
}

async function capturePage(
  page: Page
): Promise<BrowserPageEvidence> {
  const evidence = await extractPageEvidence(page);

  const screenshotBuffer = await page.screenshot({
    type: "jpeg",
    quality: SCREENSHOT_QUALITY,
    fullPage: false,
    animations: "disabled",
    timeout: 10000,
  });

  return {
    ...evidence,
    screenshot: `data:image/jpeg;base64,${screenshotBuffer.toString(
      "base64"
    )}`,
  };
}

export async function POST(request: Request) {
  let browser: Awaited<
    ReturnType<typeof chromium.launch>
  > | null = null;

  try {
    const body = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const requestedUrl = await validateWebsiteUrl(body.url);

    if (!requestedUrl) {
      return NextResponse.json(
        {
          error:
            "Please provide a valid public HTTP or HTTPS website URL. Private and local addresses are not allowed.",
        },
        { status: 400 }
      );
    }

    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];
    const exploredPages: BrowserPageEvidence[] = [];
    const interactions: InteractionEvidence[] = [];
    const exploredUrls = new Set<string>();

    browser = await chromium.launch({
      headless: true,
      args: ["--disable-dev-shm-usage"],
    });

    const context = await browser.newContext({
      viewport: {
        width: 1365,
        height: 900,
      },
      ignoreHTTPSErrors: false,
      serviceWorkers: "block",
    });

    const page = await context.newPage();

    page.setDefaultNavigationTimeout(PAGE_TIMEOUT);
    page.setDefaultTimeout(5000);

    // Validate every requested network destination.
    await page.route("**/*", async (route) => {
      try {
        const requestUrl = new URL(
          route.request().url()
        );

        if (
          requestUrl.protocol !== "http:" &&
          requestUrl.protocol !== "https:"
        ) {
          await route.abort();
          return;
        }

        const isPublic = await validatePublicHost(
          requestUrl.hostname
        );

        if (!isPublic) {
          await route.abort();
          return;
        }

        await route.continue();
      } catch {
        await route.abort();
      }
    });

    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        consoleErrors.length < 30
      ) {
        consoleErrors.push(
          message.text().slice(0, 500)
        );
      }
    });

    page.on("requestfailed", (failedRequest) => {
      if (failedRequests.length < 30) {
        failedRequests.push(
          `${failedRequest.url().slice(0, 300)}: ${
            failedRequest.failure()?.errorText ||
            "Request failed"
          }`
        );
      }
    });

    // Close unexpected popups.
    context.on("page", (newPage) => {
      if (newPage !== page) {
        newPage.close().catch(() => {});
      }
    });

    // STEP 1: Open and inspect the requested website.
    const initialResponse = await page.goto(
      requestedUrl.toString(),
      {
        waitUntil: "domcontentloaded",
        timeout: PAGE_TIMEOUT,
      }
    );

    await page.waitForTimeout(1000);

    if (
      !initialResponse ||
      initialResponse.status() >= 400
    ) {
      return NextResponse.json(
        {
          error:
            "The website could not be opened successfully. Please check the URL and try again.",
          statusCode: initialResponse?.status() ?? null,
        },
        { status: 422 }
      );
    }

    const initialUrl = page.url();
    const initialParsedUrl = new URL(initialUrl);

    if (
      !(await validatePublicHost(
        initialParsedUrl.hostname
      ))
    ) {
      return NextResponse.json(
        {
          error:
            "The website redirected to a restricted destination. Inspection was stopped.",
        },
        { status: 403 }
      );
    }

    const initialEvidence = await capturePage(page);

    exploredPages.push(initialEvidence);
    exploredUrls.add(initialUrl);

    const originalOrigin = initialParsedUrl.origin;

    // STEP 2: Select safe, visible, same-origin links.
    const candidates = initialEvidence.links
      .map((link) => {
        try {
          return {
            text: link.text,
            url: new URL(link.href),
          };
        } catch {
          return null;
        }
      })
      .filter(
        (
          item
        ): item is { text: string; url: URL } => {
          if (!item) return false;

          return (
            (item.url.protocol === "http:" ||
              item.url.protocol === "https:") &&
            item.url.origin === originalOrigin &&
            !item.url.hash &&
            !isUnsafeNavigation(
              item.text,
              item.url.toString()
            ) &&
            !exploredUrls.has(item.url.toString())
          );
        }
      )
      .slice(0, MAX_LINKS_TO_EXPLORE);

    // STEP 3: Click selected links using Playwright.
    for (const candidate of candidates) {
      if (exploredPages.length >= MAX_TOTAL_PAGES) {
        break;
      }

      const targetUrl = await validateWebsiteUrl(
        candidate.url.toString()
      );

      if (!targetUrl) {
        interactions.push({
          action: `Click link: ${candidate.text}`,
          sourceUrl: initialUrl,
          targetUrl: candidate.url.toString(),
          resultingUrl: initialUrl,
          navigationOccurred: false,
          status: "blocked",
          message:
            "The link destination did not pass URL safety checks.",
        });

        continue;
      }

      try {
        // Return to the original page before each attempt.
        if (page.url() !== initialUrl) {
          await page.goto(initialUrl, {
            waitUntil: "domcontentloaded",
            timeout: PAGE_TIMEOUT,
          });
        }

        const sourceUrl = page.url();

        // Find the current DOM index for the exact link.
        const anchorIndex = await page
          .locator("a[href]")
          .evaluateAll((anchors, expectedHref) => {
            return anchors.findIndex((element) => {
              const anchor =
                element as HTMLAnchorElement;

              return (
                anchor.href === expectedHref &&
                anchor.target !== "_blank" &&
                !anchor.hasAttribute("download")
              );
            });
          }, targetUrl.toString());

        if (anchorIndex < 0) {
          interactions.push({
            action: `Click link: ${candidate.text}`,
            sourceUrl,
            targetUrl: targetUrl.toString(),
            resultingUrl: sourceUrl,
            navigationOccurred: false,
            status: "blocked",
            message:
              "The observed link was not available as a safe, same-page anchor.",
          });

          continue;
        }

        const navigationPromise = page
          .waitForNavigation({
            waitUntil: "domcontentloaded",
            timeout: 6000,
          })
          .catch(() => null);

        // Use a real Playwright click rather than invoking
        // anchor.click() directly in the page.
        await page
          .locator("a[href]")
          .nth(anchorIndex)
          .click({
            timeout: 5000,
            noWaitAfter: true,
          });

        await navigationPromise;

        // Allow client-side rendering to settle.
        await page.waitForTimeout(1000);

        const resultingUrl = page.url();
        const resultingParsedUrl = new URL(
          resultingUrl
        );

        if (
          resultingParsedUrl.origin !== originalOrigin ||
          !(await validatePublicHost(
            resultingParsedUrl.hostname
          ))
        ) {
          interactions.push({
            action: `Click link: ${candidate.text}`,
            sourceUrl,
            targetUrl: targetUrl.toString(),
            resultingUrl,
            navigationOccurred: false,
            status: "blocked",
            message:
              "The resulting destination was outside the allowed origin. Inspection was stopped for this interaction.",
          });

          await page
            .goto(initialUrl, {
              waitUntil: "domcontentloaded",
              timeout: PAGE_TIMEOUT,
            })
            .catch(() => {});

          continue;
        }

        const navigationOccurred =
          resultingUrl !== sourceUrl;

        // A click without a URL change is not counted as a
        // verified navigation. It may have triggered an SPA
        // state change, but that is not confirmed here.
        if (!navigationOccurred) {
          interactions.push({
            action: `Click link: ${
              candidate.text || "Unnamed link"
            }`,
            sourceUrl,
            targetUrl: targetUrl.toString(),
            resultingUrl,
            navigationOccurred: false,
            status: "no-navigation",
            message:
              "The link was clicked, but no URL change was observed. A client-side state change is not confirmed.",
          });

          continue;
        }

        if (
          exploredUrls.has(resultingUrl) ||
          exploredPages.length >= MAX_TOTAL_PAGES
        ) {
          interactions.push({
            action: `Click link: ${candidate.text}`,
            sourceUrl,
            targetUrl: targetUrl.toString(),
            resultingUrl,
            navigationOccurred: true,
            status: "no-navigation",
            message:
              "Navigation occurred, but the resulting URL was already inspected or the page limit was reached.",
          });

          continue;
        }

        const pageEvidence = await capturePage(page);

        exploredPages.push(pageEvidence);
        exploredUrls.add(resultingUrl);

        interactions.push({
          action: `Click link: ${
            candidate.text || "Unnamed link"
          }`,
          sourceUrl,
          targetUrl: targetUrl.toString(),
          resultingUrl,
          navigationOccurred: true,
          status: "success",
          screenshot: pageEvidence.screenshot,
          message:
            "The link was clicked and a different same-origin URL was observed.",
        });

        // Return to the initial page for the next link.
        await page.goto(initialUrl, {
          waitUntil: "domcontentloaded",
          timeout: PAGE_TIMEOUT,
        });
      } catch (error) {
        interactions.push({
          action: `Click link: ${
            candidate.text || "Unnamed link"
          }`,
          sourceUrl: initialUrl,
          targetUrl: targetUrl.toString(),
          resultingUrl: page.url(),
          navigationOccurred: page.url() !== initialUrl,
          status: "failed",
          message:
            error instanceof Error
              ? error.message.slice(0, 300)
              : "The interaction could not be completed.",
        });

        await page
          .goto(initialUrl, {
            waitUntil: "domcontentloaded",
            timeout: PAGE_TIMEOUT,
          })
          .catch(() => {});
      }
    }

    const successfulNavigations = interactions.filter(
      (item) =>
        item.status === "success" &&
        item.navigationOccurred
    ).length;

    const finalEvidence = exploredPages[0];

    return NextResponse.json({
      success: true,
      requestedUrl: requestedUrl.toString(),
      finalUrl: finalEvidence.url,
      title: finalEvidence.title,
      description: "",
      headings: finalEvidence.headings,
      visibleText: finalEvidence.visibleText,
      buttons: finalEvidence.buttons,
      links: finalEvidence.links,
      forms: finalEvidence.forms,

      exploredPages,
      interactions,

      explorationSummary: {
        pagesVisited: exploredPages.length,
        maximumPages: MAX_TOTAL_PAGES,
        linksClicked: successfulNavigations,
        buttonsClicked: 0,
        formsSubmitted: 0,
        interactionsVerified:
          successfulNavigations > 0,
        verificationScope:
          "Only successful same-origin link clicks that produced a different URL are counted as verified navigation. Buttons and forms are not interacted with.",
      },

      browserEvidence: {
        consoleErrors,
        failedRequests,
      },

      inspectionLimitations: [
        "Only the initial page and a limited number of same-origin links were inspected.",
        "Only selected visible links were clicked.",
        "A link click is counted as successful navigation only when a different same-origin URL is observed.",
        "Buttons were identified but not clicked.",
        "Forms were identified but not submitted.",
        "No login, purchase, payment, account modification, or destructive action was performed.",
        "A successful link click does not establish that the complete user workflow works.",
        "Client-side interactions that do not change the URL are not verified by this version.",
      ],

      inspectedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error(
      "SimUser browser inspection error:",
      error
    );

    return NextResponse.json(
      {
        error:
          "The website could not be inspected. It may be unavailable, block automated browsers, or have timed out.",
      },
      { status: 500 }
    );
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
