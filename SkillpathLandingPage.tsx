/**
 * Skillpath — Framer Code Component
 * =================================
 *
 * A complete landing page (Hero + Courses + About + Contact + Footer) for the
 * fictional learning platform "Skillpath".
 *
 * Live data (both fetched in the browser with plain fetch(), GET only):
 *   - Courses: https://syncsphere-hiv6.onrender.com/assignment/course-data
 *   - Region:  https://syncsphere-hiv6.onrender.com/assignment/country-code
 *
 * Behavior notes:
 *   - The course API intentionally fails ~1 in 3 requests; loading, error,
 *     empty and success states are all handled.
 *   - The region API can fail independently of the course API. When it fails,
 *     prices gracefully fall back to INR and the courses are still shown.
 *   - "IN"  -> prices from pricePaise  (paise / 100, formatted en-IN)
 *   - "US"  -> prices from priceUsdCents (cents / 100, formatted en-US)
 */

import * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addPropertyControls, ControlType } from "framer";

/* ------------------------------------------------------------------ */
/* API                                                                */
/* ------------------------------------------------------------------ */

const COURSES_URL =
  "https://syncsphere-hiv6.onrender.com/assignment/course-data";
const COUNTRY_URL =
  "https://syncsphere-hiv6.onrender.com/assignment/country-code";

/** Give slow responses (e.g. Render free-tier cold starts) room to answer. */
const REQUEST_TIMEOUT_MS = 20000;

/**
 * Shared fetch helper: GET + JSON parsing + timeout + abort support.
 * Throws on any failure (non-2xx status, network error, invalid JSON).
 */
async function fetchJson(url: string, outerSignal: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  outerSignal.addEventListener("abort", forwardAbort);

  try {
    const response = await fetch(url, { method: "GET", signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
    outerSignal.removeEventListener("abort", forwardAbort);
  }
}

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

interface Course {
  courseName?: string;
  description?: string;
  mainCategory?: string;
  pricePaise?: number;
  priceUsdCents?: number;
  refundable?: boolean;
}

type CountryCode = "IN" | "US";
type SortOption = "default" | "price-asc" | "price-desc";

/* ------------------------------------------------------------------ */
/* Data validation & currency formatting                              */
/* ------------------------------------------------------------------ */

/** The course API must return an array. Anything else is treated as a failure. */
function parseCourses(data: unknown): Course[] {
  if (!Array.isArray(data)) {
    throw new Error("Course data is not an array");
  }
  return data;
}

/** Only "IN" and "US" are supported. Any other shape means "unknown region". */
function parseCountryCode(data: unknown): CountryCode | null {
  if (data && typeof data === "object" && "country_code" in data) {
    const code = (data as { country_code: unknown }).country_code;
    if (code === "IN" || code === "US") {
      return code;
    }
  }
  return null;
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

function formatPrice(course: Course, countryCode: CountryCode): string {
  if (countryCode === "IN") {
    // pricePaise is stored in paise (100 paise = 1 rupee).
    const rupees = (course.pricePaise ?? 0) / 100;
    return inrFormatter.format(rupees);
  }
  // priceUsdCents is stored in cents (100 cents = 1 dollar).
  const dollars = (course.priceUsdCents ?? 0) / 100;
  return usdFormatter.format(dollars);
}

/** Raw comparable value used for price sorting, in the currency being shown. */
function priceValue(course: Course, countryCode: CountryCode): number {
  return countryCode === "IN"
    ? (course.pricePaise ?? 0)
    : (course.priceUsdCents ?? 0);
}

/* ------------------------------------------------------------------ */
/* Hero                                                               */
/* ------------------------------------------------------------------ */

function Hero({ onNavClick }: { onNavClick: (id: string) => void }) {
  return (
    <header className="sp-hero">
      <div className="sp-container">
        <nav className="sp-hero-nav" aria-label="Primary">
          <Logo tone="dark" />
          <div className="sp-nav-links">
            <a
              className="sp-nav-link"
              href="#courses"
              onClick={(event) => {
                event.preventDefault();
                onNavClick("courses");
              }}
            >
              Courses
            </a>
            <a
              className="sp-nav-link"
              href="#about"
              onClick={(event) => {
                event.preventDefault();
                onNavClick("about");
              }}
            >
              About
            </a>
            <a
              className="sp-nav-link"
              href="#contact"
              onClick={(event) => {
                event.preventDefault();
                onNavClick("contact");
              }}
            >
              Contact
            </a>
          </div>
        </nav>

        <div className="sp-hero-body">
          <span className="sp-hero-badge">Hands-on learning</span>
          <h1 className="sp-hero-title">Learn skills that move you forward.</h1>
          <p className="sp-hero-sub">
            Practical courses designed to help you build real skills, create
            better work, and keep moving.
          </p>
          <button
            type="button"
            className="sp-btn sp-btn-primary"
            onClick={() => onNavClick("courses")}
          >
            Explore Courses
          </button>
        </div>
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Courses section                                                    */
/* ------------------------------------------------------------------ */

type CoursesSectionProps = {
  courses: Course[];
  loading: boolean;
  error: boolean;
  countryError: boolean;
  countryCode: CountryCode;
  search: string;
  sort: SortOption;
  onSearchChange: (value: string) => void;
  onSortChange: (value: SortOption) => void;
  onRetry: () => void;
};

function CoursesSection(props: CoursesSectionProps) {
  const {
    courses,
    loading,
    error,
    countryError,
    countryCode,
    search,
    sort,
    onSearchChange,
    onSortChange,
    onRetry,
  } = props;

  // Search + sort are applied client-side to the fetched courses only.
  const visibleCourses = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = courses.filter((course) => {
      if (!query) return true;
      const haystack = [course.courseName, course.description, course.mainCategory]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });

    if (sort === "price-asc") {
      return [...filtered].sort(
        (a, b) => priceValue(a, countryCode) - priceValue(b, countryCode)
      );
    }
    if (sort === "price-desc") {
      return [...filtered].sort(
        (a, b) => priceValue(b, countryCode) - priceValue(a, countryCode)
      );
    }
    return filtered;
  }, [courses, search, sort, countryCode]);

  return (
    <section className="sp-section" id="courses">
      <div className="sp-container">
        <div className="sp-section-head">
          <h2 className="sp-section-title">Explore your next skill</h2>
          <p className="sp-section-sub">
            Practical, learner-focused courses taught by people who do the work —
            start where you are and keep moving.
          </p>
        </div>

        {loading && <LoadingSkeleton />}

        {!loading && error && <ErrorState onRetry={onRetry} />}

        {!loading && !error && (
          <>
            <div className="sp-toolbar">
              <SearchInput value={search} onChange={onSearchChange} />
              <SortSelect value={sort} onChange={onSortChange} />
            </div>

            {countryError && (
              <p className="sp-notice" role="status">
                Couldn&rsquo;t detect your region &mdash; showing prices in INR.
              </p>
            )}

            {courses.length === 0 ? (
              <EmptyState />
            ) : visibleCourses.length === 0 ? (
              <NoResultsState onClearSearch={() => onSearchChange("")} />
            ) : (
              <div className="sp-grid">
                {visibleCourses.map((course, index) => (
                  <CourseCard
                    key={`${course.courseName ?? "course"}-${index}`}
                    course={course}
                    countryCode={countryCode}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function SearchInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const id = React.useId();
  return (
    <div className="sp-search">
      <label className="sp-sr-only" htmlFor={id}>
        Search courses
      </label>
      <svg
        className="sp-search-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.35-4.35" />
      </svg>
      <input
        id={id}
        type="search"
        className="sp-input"
        placeholder="Search by name, topic, or category"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
      />
      {value && (
        <button
          type="button"
          className="sp-search-clear"
          onClick={() => onChange("")}
          aria-label="Clear search"
        >
          &times;
        </button>
      )}
    </div>
  );
}

function SortSelect({
  value,
  onChange,
}: {
  value: SortOption;
  onChange: (value: SortOption) => void;
}) {
  const id = React.useId();
  return (
    <div className="sp-sort">
      <label className="sp-sr-only" htmlFor={id}>
        Sort courses
      </label>
      <select
        id={id}
        className="sp-select"
        value={value}
        onChange={(event) => onChange(event.target.value as SortOption)}
      >
        <option value="default">Sort: Default</option>
        <option value="price-asc">Price: Low to High</option>
        <option value="price-desc">Price: High to Low</option>
      </select>
    </div>
  );
}

function CourseCard({
  course,
  countryCode,
}: {
  course: Course;
  countryCode: CountryCode;
}) {
  return (
    <article className="sp-card">
      <div className="sp-card-top">
        {course.mainCategory && (
          <span className="sp-category">{course.mainCategory}</span>
        )}
        {course.refundable === true && (
          <span className="sp-refundable">Refundable</span>
        )}
      </div>
      <h3 className="sp-card-title">{course.courseName || "Untitled course"}</h3>
      <p className="sp-card-desc">
        {course.description || "No description provided."}
      </p>
      <div className="sp-card-footer">
        <span className="sp-price">{formatPrice(course, countryCode)}</span>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Loading / error / empty states                                     */
/* ------------------------------------------------------------------ */

function LoadingSkeleton() {
  return (
    <>
      <p className="sp-sr-only" role="status">
        Loading courses&hellip;
      </p>
      <div className="sp-grid" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <div className="sp-card sp-card-skeleton" key={index}>
            <span className="sp-skeleton-line sp-skeleton-pill" />
            <span className="sp-skeleton-line sp-skeleton-title" />
            <span className="sp-skeleton-line" />
            <span className="sp-skeleton-line sp-skeleton-line-short" />
            <span className="sp-skeleton-line sp-skeleton-price" />
          </div>
        ))}
      </div>
    </>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="sp-state" role="alert">
      <div className="sp-state-icon">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
          <path d="m3 3 18 18" />
        </svg>
      </div>
      <h3 className="sp-state-title">We couldn&rsquo;t load the courses right now.</h3>
      <p className="sp-state-text">
        Something went wrong on our side. Please give it another try.
      </p>
      <button type="button" className="sp-btn sp-btn-primary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="sp-state">
      <div className="sp-state-icon">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M22 12h-6l-2 3h-4l-2-3H2" />
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z" />
        </svg>
      </div>
      <h3 className="sp-state-title">No courses available right now.</h3>
      <p className="sp-state-text">
        New courses are added regularly &mdash; check back soon.
      </p>
    </div>
  );
}

function NoResultsState({ onClearSearch }: { onClearSearch: () => void }) {
  return (
    <div className="sp-state">
      <div className="sp-state-icon">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.35-4.35" />
          <path d="m8.5 8.5 5 5" />
          <path d="m13.5 8.5-5 5" />
        </svg>
      </div>
      <h3 className="sp-state-title">No courses match your search.</h3>
      <p className="sp-state-text">
        Try a different keyword, or clear the search to see all courses.
      </p>
      <button
        type="button"
        className="sp-btn sp-btn-secondary"
        onClick={onClearSearch}
      >
        Clear search
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* About section                                                       */
/* ------------------------------------------------------------------ */

const FEATURES: {
  title: string;
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    title: "Practical Learning",
    description:
      "Build real projects from day one and finish each course with work you can actually show.",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
      </svg>
    ),
  },
  {
    title: "Industry-Focused Courses",
    description:
      "Curriculum designed alongside practitioners who use these skills every day.",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="2" y="7" width="20" height="14" rx="2" />
        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
      </svg>
    ),
  },
  {
    title: "Learn Anytime, Anywhere",
    description:
      "Self-paced lessons that work on any device, whenever your schedule allows.",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    ),
  },
];

function AboutSection() {
  return (
    <section className="sp-section sp-about" id="about">
      <div className="sp-container">
        <div className="sp-section-head">
          <h2 className="sp-section-title">About Skillpath</h2>
          <p className="sp-section-sub">
            Skillpath is a practical online learning platform built for people who
            want to do, not just watch. Our courses blend focused lessons with
            real projects, so every hour you spend learning moves you closer to
            work you&rsquo;re proud of.
          </p>
        </div>
        <div className="sp-features">
          {FEATURES.map((feature) => (
            <div className="sp-feature" key={feature.title}>
              <div className="sp-feature-icon">{feature.icon}</div>
              <h3 className="sp-feature-title">{feature.title}</h3>
              <p className="sp-feature-text">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Contact section                                                     */
/* ------------------------------------------------------------------ */

const CONTACT_DETAILS: {
  label: string;
  value: string;
  href?: string;
  icon: React.ReactNode;
}[] = [
  {
    label: "Email",
    value: "hello@skillpath.com",
    href: "mailto:hello@skillpath.com",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
      </svg>
    ),
  },
  {
    label: "Phone",
    value: "+1 (555) 123-4567",
    href: "tel:+15551234567",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
      </svg>
    ),
  },
  {
    label: "Location",
    value: "Remote-first Learning Platform",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
  },
];

function ContactSection() {
  return (
    <section className="sp-section sp-contact" id="contact">
      <div className="sp-container">
        <div className="sp-contact-grid">
          <div className="sp-contact-intro">
            <h2 className="sp-section-title">Contact Us</h2>
            <p className="sp-section-sub">
              Have a question about a course, pricing, or partnerships? Our team
              would love to hear from you.
            </p>
            <a className="sp-btn sp-btn-primary" href="mailto:hello@skillpath.com">
              Get in Touch
            </a>
          </div>
          <div className="sp-contact-details">
            {CONTACT_DETAILS.map((detail) => (
              <div className="sp-contact-row" key={detail.label}>
                <div className="sp-contact-icon">{detail.icon}</div>
                <div>
                  <span className="sp-contact-label">{detail.label}</span>
                  {detail.href ? (
                    <a className="sp-contact-value" href={detail.href}>
                      {detail.value}
                    </a>
                  ) : (
                    <span className="sp-contact-value">{detail.value}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Footer                                                             */
/* ------------------------------------------------------------------ */

function Footer({ onNavClick }: { onNavClick: (id: string) => void }) {
  const scrollTo = (id: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onNavClick(id);
  };
  return (
    <footer className="sp-footer">
      <div className="sp-container sp-footer-inner">
        <Logo tone="light" />
        <nav className="sp-footer-links" aria-label="Footer">
          <a href="#about" className="sp-footer-link" onClick={scrollTo("about")}>
            About
          </a>
          <a href="#courses" className="sp-footer-link" onClick={scrollTo("courses")}>
            Courses
          </a>
          <a href="#contact" className="sp-footer-link" onClick={scrollTo("contact")}>
            Contact
          </a>
        </nav>
        <p className="sp-footer-copy">&copy; 2026 Skillpath. All rights reserved.</p>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ */
/* Logo (used in the hero nav and the footer)                         */
/* ------------------------------------------------------------------ */

function Logo({ tone }: { tone: "dark" | "light" }) {
  return (
    <span className="sp-logo">
      <svg className="sp-logo-mark" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--sp-accent)" />
        <path
          d="M9 16h14m0 0-4.5-4.5M23 16l-4.5 4.5"
          stroke="#fff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
      <span className={tone === "light" ? "sp-logo-name sp-logo-name-light" : "sp-logo-name"}>
        Skillpath
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Main component                                                     */
/* ------------------------------------------------------------------ */

type SkillpathLandingPageProps = {
  /** Primary brand color, used for buttons, badges and highlights. */
  accentColor?: string;
  /** Border radius of the course cards, in px. */
  cardRadius?: number;
};

export function SkillpathLandingPage({
  accentColor = "#6366F1",
  cardRadius = 16,
}: SkillpathLandingPageProps) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [countryCode, setCountryCode] = useState<CountryCode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [countryError, setCountryError] = useState(false);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortOption>("default");

  // Holds the in-flight requests so they can be aborted on retry/unmount.
  const abortRef = useRef<AbortController | null>(null);

  const loadCourses = useCallback(async (signal: AbortSignal) => {
    try {
      const data = await fetchJson(COURSES_URL, signal);
      setCourses(parseCourses(data));
      setError(false);
    } catch {
      if (signal.aborted) return; // unmounted or superseded — ignore
      setError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  const loadCountry = useCallback(async (signal: AbortSignal) => {
    try {
      const data = await fetchJson(COUNTRY_URL, signal);
      const parsed = parseCountryCode(data);
      if (parsed) {
        setCountryCode(parsed);
        setCountryError(false);
      } else {
        // Malformed response — fall back to INR without failing the section.
        setCountryCode(null);
        setCountryError(true);
      }
    } catch {
      if (signal.aborted) return;
      // Failed request — fall back to INR without failing the section.
      setCountryCode(null);
      setCountryError(true);
    }
  }, []);

  const startLoad = useCallback(() => {
    abortRef.current?.abort(); // cancel anything still in flight
    const controller = new AbortController();
    abortRef.current = controller;

    // Clear stale state before every attempt (initial load and retries).
    setLoading(true);
    setError(false);
    setCountryError(false);

    loadCourses(controller.signal);
    loadCountry(controller.signal);
  }, [loadCourses, loadCountry]);

  useEffect(() => {
    startLoad();
    return () => abortRef.current?.abort();
  }, [startLoad]);

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  // The country endpoint can fail while the courses are fine — fall back to INR.
  const effectiveCountry: CountryCode = countryCode ?? "IN";

  return (
    <div
      className="sp-root"
      style={
        {
          "--sp-accent": accentColor,
          "--sp-radius": `${cardRadius}px`,
        } as React.CSSProperties
      }
    >
      <style>{STYLES}</style>
      <Hero onNavClick={scrollToSection} />
      <CoursesSection
        courses={courses}
        loading={loading}
        error={error}
        countryError={countryError}
        countryCode={effectiveCountry}
        search={search}
        sort={sort}
        onSearchChange={setSearch}
        onSortChange={setSort}
        onRetry={startLoad}
      />
      <AboutSection />
      <ContactSection />
      <Footer onNavClick={scrollToSection} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Property controls (used by the Framer editor)                      */
/* ------------------------------------------------------------------ */

addPropertyControls(SkillpathLandingPage, {
  accentColor: {
    type: ControlType.Color,
    defaultValue: "#6366F1",
    title: "Accent color",
  },
  cardRadius: {
    type: ControlType.Number,
    defaultValue: 16,
    min: 0,
    max: 32,
    title: "Card radius",
  },
});

/* ------------------------------------------------------------------ */
/* Styles                                                             */
/* ------------------------------------------------------------------ */

const STYLES = `
  .sp-root {
    --sp-accent: #6366F1;
    --sp-radius: 16px;
    --sp-accent-soft: color-mix(in srgb, var(--sp-accent) 10%, white);
    --sp-accent-dark: color-mix(in srgb, var(--sp-accent) 82%, #000);
    --sp-ink: #0F172A;
    --sp-ink-soft: #475569;
    --sp-muted: #94A3B8;
    --sp-border: #E6E8F0;
    --sp-bg-soft: #F4F5FB;
    --sp-surface: #FFFFFF;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    background: #FFFFFF;
    color: var(--sp-ink);
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }
  .sp-root *,
  .sp-root *::before,
  .sp-root *::after { box-sizing: border-box; }

  .sp-container {
    max-width: 1120px;
    margin: 0 auto;
    padding: 0 24px;
  }

  .sp-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  /* ---------------- Buttons ---------------- */
  .sp-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 13px 26px;
    border-radius: 12px;
    border: 1px solid transparent;
    font: inherit;
    font-size: 0.95rem;
    font-weight: 600;
    cursor: pointer;
    transition: transform 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
  }
  .sp-btn-primary {
    background: var(--sp-accent);
    color: #FFFFFF;
    box-shadow: 0 10px 24px -10px color-mix(in srgb, var(--sp-accent) 65%, transparent);
  }
  .sp-btn-primary:hover {
    background: var(--sp-accent-dark);
    transform: translateY(-1px);
  }
  .sp-btn-secondary {
    background: var(--sp-bg-soft);
    color: var(--sp-ink);
    border-color: var(--sp-border);
  }
  .sp-btn-secondary:hover { background: #EDEEF8; }

  .sp-root a:focus-visible,
  .sp-root button:focus-visible {
    outline: 2px solid var(--sp-accent);
    outline-offset: 2px;
  }

  /* ---------------- Hero ---------------- */
  .sp-hero {
    background:
      radial-gradient(52rem 30rem at 85% -10%, color-mix(in srgb, var(--sp-accent) 12%, transparent), transparent 60%),
      radial-gradient(40rem 26rem at -10% 110%, color-mix(in srgb, var(--sp-accent) 8%, transparent), transparent 60%),
      #FFFFFF;
    border-bottom: 1px solid var(--sp-border);
  }
  .sp-hero-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 22px 0;
  }
  .sp-logo { display: inline-flex; align-items: center; gap: 10px; }
  .sp-logo-mark { width: 34px; height: 34px; flex: none; }
  .sp-logo-name { font-size: 1.05rem; font-weight: 700; letter-spacing: -0.01em; }
  .sp-logo-name-light { color: #FFFFFF; }
  .sp-nav-link {
    font-size: 0.92rem;
    font-weight: 500;
    color: var(--sp-ink-soft);
    text-decoration: none;
    padding: 8px 12px;
    border-radius: 8px;
    transition: color 0.15s ease;
  }
  .sp-nav-link:hover { color: var(--sp-accent); }
  .sp-nav-links { display: flex; align-items: center; gap: 2px; }
  .sp-hero-body {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding: 72px 0 96px;
  }
  .sp-hero-badge {
    display: inline-flex;
    align-items: center;
    padding: 7px 14px;
    border-radius: 999px;
    background: var(--sp-accent-soft);
    color: var(--sp-accent-dark);
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  .sp-hero-title {
    margin: 22px 0 0;
    font-size: clamp(2.25rem, 5.5vw, 3.6rem);
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.08;
    max-width: 760px;
  }
  .sp-hero-sub {
    margin: 18px 0 0;
    font-size: 1.125rem;
    color: var(--sp-ink-soft);
    max-width: 560px;
  }
  .sp-hero-body .sp-btn { margin-top: 32px; }

  /* ---------------- Courses section ---------------- */
  .sp-section {
    background: var(--sp-bg-soft);
    padding: 88px 0 104px;
  }
  .sp-section-head {
    max-width: 640px;
    margin: 0 auto 40px;
    text-align: center;
  }
  .sp-section-title {
    margin: 0;
    font-size: clamp(1.75rem, 3.2vw, 2.4rem);
    font-weight: 800;
    letter-spacing: -0.02em;
  }
  .sp-section-sub {
    margin: 12px 0 0;
    font-size: 1.02rem;
    color: var(--sp-ink-soft);
  }

  .sp-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    margin-bottom: 28px;
  }
  .sp-search { position: relative; flex: 1 1 320px; max-width: 440px; }
  .sp-search-icon {
    position: absolute;
    left: 13px;
    top: 50%;
    transform: translateY(-50%);
    width: 17px;
    height: 17px;
    color: var(--sp-muted);
    pointer-events: none;
  }
  .sp-input, .sp-select {
    width: 100%;
    font: inherit;
    font-size: 0.92rem;
    color: var(--sp-ink);
    background: var(--sp-surface);
    border: 1px solid var(--sp-border);
    border-radius: 10px;
    padding: 11px 14px;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .sp-input { padding-left: 40px; padding-right: 38px; }
  .sp-input::placeholder { color: var(--sp-muted); }
  .sp-input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }
  .sp-input:focus, .sp-select:focus {
    outline: none;
    border-color: var(--sp-accent);
    box-shadow: 0 0 0 3px var(--sp-accent-soft);
  }
  .sp-search-clear {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--sp-muted);
    font-size: 1.05rem;
    cursor: pointer;
  }
  .sp-search-clear:hover { background: var(--sp-bg-soft); color: var(--sp-ink); }
  .sp-sort { flex: none; }
  .sp-select { width: auto; min-width: 210px; cursor: pointer; }

  .sp-notice {
    margin: 0 0 20px;
    padding: 10px 14px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--sp-accent) 6%, white);
    border: 1px solid color-mix(in srgb, var(--sp-accent) 18%, white);
    color: var(--sp-ink-soft);
    font-size: 0.88rem;
  }

  /* ---------------- Grid & cards ---------------- */
  .sp-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 24px;
  }
  @media (min-width: 640px) {
    .sp-grid { grid-template-columns: repeat(2, 1fr); }
  }
  @media (min-width: 1024px) {
    .sp-grid { grid-template-columns: repeat(3, 1fr); }
  }

  .sp-card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: var(--sp-surface);
    border: 1px solid var(--sp-border);
    border-radius: var(--sp-radius);
    padding: 24px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px -18px rgba(15, 23, 42, 0.18);
    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
  }
  .sp-card:hover {
    transform: translateY(-3px);
    box-shadow: 0 12px 32px -16px rgba(15, 23, 42, 0.28);
    border-color: color-mix(in srgb, var(--sp-accent) 30%, var(--sp-border));
  }
  .sp-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 16px;
  }
  .sp-category {
    display: inline-block;
    padding: 5px 11px;
    border-radius: 999px;
    background: var(--sp-accent-soft);
    color: var(--sp-accent-dark);
    font-size: 0.76rem;
    font-weight: 600;
    letter-spacing: 0.01em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }
  .sp-refundable {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    border-radius: 999px;
    background: #EAFBF1;
    color: #067647;
    font-size: 0.76rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .sp-card-title {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 700;
    letter-spacing: -0.01em;
    line-height: 1.3;
    overflow-wrap: break-word;
  }
  .sp-card-desc {
    margin: 10px 0 0;
    font-size: 0.93rem;
    line-height: 1.55;
    color: var(--sp-ink-soft);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    flex: 1;
  }
  .sp-card-footer {
    margin-top: 18px;
    padding-top: 16px;
    border-top: 1px solid #F0F1F7;
  }
  .sp-price {
    font-size: 1.3rem;
    font-weight: 800;
    letter-spacing: -0.01em;
    color: var(--sp-ink);
  }

  /* ---------------- Skeleton ---------------- */
  .sp-card-skeleton { pointer-events: none; }
  .sp-skeleton-line {
    position: relative;
    display: block;
    height: 13px;
    border-radius: 7px;
    background: #EEF0F7;
    overflow: hidden;
    margin-top: 14px;
  }
  .sp-skeleton-line::after {
    content: "";
    position: absolute;
    inset: 0;
    transform: translateX(-100%);
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.75), transparent);
    animation: sp-shimmer 1.5s infinite;
  }
  .sp-skeleton-pill { width: 88px; height: 24px; border-radius: 999px; margin-top: 0; }
  .sp-skeleton-title { width: 62%; height: 18px; }
  .sp-skeleton-line-short { width: 84%; }
  .sp-skeleton-price { width: 96px; height: 20px; margin-top: 26px; }
  @keyframes sp-shimmer {
    to { transform: translateX(100%); }
  }

  /* ---------------- Empty / error states ---------------- */
  .sp-state {
    max-width: 460px;
    margin: 24px auto 8px;
    padding: 56px 24px;
    text-align: center;
    background: var(--sp-surface);
    border: 1px dashed var(--sp-border);
    border-radius: var(--sp-radius);
  }
  .sp-state-icon {
    width: 56px;
    height: 56px;
    margin: 0 auto 18px;
    display: grid;
    place-items: center;
    border-radius: 16px;
    background: var(--sp-bg-soft);
    color: var(--sp-ink-soft);
  }
  .sp-state-icon svg { width: 26px; height: 26px; }
  .sp-state-title { margin: 0; font-size: 1.2rem; font-weight: 700; }
  .sp-state-text { margin: 8px 0 0; color: var(--sp-ink-soft); font-size: 0.95rem; }
  .sp-state .sp-btn { margin-top: 22px; }

  /* ---------------- About section ---------------- */
  .sp-about { background: #FFFFFF; }
  .sp-features {
    display: grid;
    grid-template-columns: 1fr;
    gap: 24px;
  }
  @media (min-width: 640px) {
    .sp-features { grid-template-columns: repeat(2, 1fr); }
  }
  @media (min-width: 1024px) {
    .sp-features { grid-template-columns: repeat(3, 1fr); }
  }
  .sp-feature {
    background: var(--sp-surface);
    border: 1px solid var(--sp-border);
    border-radius: var(--sp-radius);
    padding: 26px 24px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px -18px rgba(15, 23, 42, 0.18);
    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
  }
  .sp-feature:hover {
    transform: translateY(-3px);
    box-shadow: 0 12px 32px -16px rgba(15, 23, 42, 0.28);
    border-color: color-mix(in srgb, var(--sp-accent) 30%, var(--sp-border));
  }
  .sp-feature-icon {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border-radius: 12px;
    background: var(--sp-accent-soft);
    color: var(--sp-accent-dark);
    margin-bottom: 16px;
  }
  .sp-feature-icon svg { width: 22px; height: 22px; }
  .sp-feature-title { margin: 0; font-size: 1.05rem; font-weight: 700; }
  .sp-feature-text {
    margin: 8px 0 0;
    font-size: 0.92rem;
    line-height: 1.55;
    color: var(--sp-ink-soft);
  }

  /* ---------------- Contact section ---------------- */
  .sp-contact { background: var(--sp-bg-soft); }
  .sp-contact-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 40px;
    align-items: center;
  }
  @media (min-width: 1024px) {
    .sp-contact-grid { grid-template-columns: 1fr 1fr; gap: 64px; }
  }
  .sp-contact-intro .sp-btn { margin-top: 28px; }
  .sp-contact-details {
    background: var(--sp-surface);
    border: 1px solid var(--sp-border);
    border-radius: var(--sp-radius);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px -18px rgba(15, 23, 42, 0.18);
    padding: 8px 24px;
  }
  .sp-contact-row {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 18px 0;
  }
  .sp-contact-row + .sp-contact-row { border-top: 1px solid #F0F1F7; }
  .sp-contact-icon {
    flex: none;
    width: 42px;
    height: 42px;
    display: grid;
    place-items: center;
    border-radius: 11px;
    background: var(--sp-accent-soft);
    color: var(--sp-accent-dark);
  }
  .sp-contact-icon svg { width: 20px; height: 20px; }
  .sp-contact-label {
    display: block;
    font-size: 0.78rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--sp-muted);
  }
  .sp-contact-value {
    display: block;
    margin-top: 2px;
    font-size: 1rem;
    font-weight: 600;
    color: var(--sp-ink);
    text-decoration: none;
  }
  a.sp-contact-value:hover { color: var(--sp-accent); }

  /* ---------------- Footer ---------------- */
  .sp-footer {
    background: #0B1220;
    color: #CBD5E1;
    padding: 56px 0 36px;
  }
  .sp-footer-inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 18px;
    text-align: center;
  }
  .sp-footer-links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 26px;
  }
  .sp-footer-link {
    color: #CBD5E1;
    text-decoration: none;
    font-size: 0.92rem;
    transition: color 0.15s ease;
  }
  .sp-footer-link:hover { color: #FFFFFF; }
  .sp-footer-copy {
    margin: 6px 0 0;
    font-size: 0.82rem;
    color: #64748B;
  }

  /* ---------------- Responsive tweaks ---------------- */
  @media (max-width: 639px) {
    .sp-container { padding: 0 20px; }
    .sp-hero-nav { flex-wrap: wrap; row-gap: 12px; }
    .sp-nav-link { padding: 8px; }
    .sp-nav-links { gap: 0; }
    .sp-hero-body { padding: 56px 0 72px; }
    .sp-section { padding: 64px 0 80px; }
    .sp-toolbar { flex-direction: column; align-items: stretch; }
    .sp-search { max-width: none; }
    .sp-select { width: 100%; min-width: 0; }
    .sp-contact-grid { gap: 32px; }
  }

  /* ---------------- Reduced motion ---------------- */
  @media (prefers-reduced-motion: reduce) {
    .sp-skeleton-line::after { animation: none; }
    .sp-btn, .sp-card, .sp-feature { transition: none; }
  }
`;
