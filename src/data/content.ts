import type { SkillsData, Project, Experience, Education, Achievement, Publication, Profile } from './types';

import skillsData from '../../assets/data/skills.json';
import projectsData from '../../assets/data/projects.json';
import experienceData from '../../assets/data/experience.json';
import educationData from '../../assets/data/education.json';
import achievementsData from '../../assets/data/achievements.json';
import publicationsData from '../../assets/data/publications.json';
import profileData from '../../assets/data/profile.json';
// Hand-kept presentation data (icons, employer links, the quote); facts stay in the hq-generated files.
import siteData from '../../assets/data/site.json';

// Single source of truth: profile lives in assets/data/profile.json so the
// SEO generator (scripts/generate-seo.mjs) and the UI read identical data.
export const profile: Profile = profileData as Profile;

export const skills = skillsData as SkillsData;
export const projects = projectsData as Project[];
export const experience = experienceData as Experience[];
export const education = educationData as Education[];
export const achievements = achievementsData as Achievement[];
export const publications = publicationsData as Publication[];

export const featuredProjects = projects.filter((p) => p.showInHome);
// CV projects: the ones with a `cv` block, flattened for the Resume overlay
// the live site and the repo; a "view" link that is only a GitHub page is dropped for the repo,
// and a private repo's link is left off (it 404s for recruiters)
const cvLinks = ({ view, code }: Project['links'], repoPrivate?: boolean) =>
  [view && !view.includes('github.com') ? view : undefined, repoPrivate ? undefined : code ?? (view?.includes('github.com') ? view : undefined)].filter((l) => l !== undefined);
// projects with a working live site come first (Siam: live links are what a reader clicks); order is stable otherwise
const isLive = ({ view }: Project['links']) => !!view && !view.includes('github.com');
export const cvProjects = projects
  .flatMap(({ name, cv, links, repoPrivate }) => (cv ? [{ name, live: isLive(links), links: cvLinks(links, repoPrivate), ...cv }] : []))
  .sort((a, b) => Number(b.live) - Number(a.live));
export const featuredPublications = publications.filter((p) => p.showInHome);
export const featuredExperience = experience.filter((e) => e.showInHome);


const stripExt = (name: string) => name.replace(/\.(webp|png|jpg|jpeg)$/i, '');
export const getProjectImage = (name: string) => `/images/projects/${stripExt(name)}.webp`;

export const profileImage = '/images/profile2.webp';

/** URL-safe slug: "Arché Intelligence Lab" -> "arche-intelligence-lab". */
export const slugify = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Paper slug from the part of the title before its colon. */
export const paperSlug = (p: Publication) => slugify(p.title.split(':')[0]);
export const workSlug = (e: Experience) => slugify(e.company);
export const projectSlug = (p: Project) => slugify(p.name);
/** Projects with a case study in hq; each gets a /projects/<slug>/ page. */
export const caseStudies = featuredProjects.filter((p) => p.caseStudy);
/** Where a project row or card goes: its case study when it has one, else the live site or the code. */
export const projectHref = (p: Project) => (p.caseStudy ? `/projects/${projectSlug(p)}/` : (p.links.view ?? p.links.code ?? '#'));

type Site = {
  projectIcons: Record<string, string>;
  companies: Record<string, { logo?: string; link?: { label: string; href: string } }>;
  quote: { text: string; by: string };
  /** Headline numbers from one role. Each `n` must appear in that role's highlights, so a changed fact fails the build. */
  feats: { company: string; items: Array<{ n: string; name: string; line: string }> };
  /** Projects shown large on the home page, in order, each with one line. */
  shots: Array<{
    project: string;
    line: string;
    /** For a picture wider than its frame: show all of it on this color instead of cropping. */
    matte?: string;
  }>;
  stickers: Array<{ label: string; mark: 't3' | 'betterAuth' | 'neovim' | 'linux'; href?: string }>;
};
const site = siteData as Site;
export const quote = site.quote;
/** Tiles beside the name: projects Siam contributes to (linked) and tools from skills.json. */
export const stickers = site.stickers;

/** Square icons in public/images/icons: real logos where the brand has one, generated tiles otherwise. */
export const projectIcon = (name: string) => (site.projectIcons[name] ? `/images/icons/${site.projectIcons[name]}` : null);
export const companyLogo = (e: Experience) => {
  const logo = site.companies[e.company]?.logo;
  return logo ? `/images/icons/${logo}` : e.logo ? `/images/experience/${e.logo}.webp` : null;
};
/** Public page for an employer, shown on its /work page. */
export const companyLink = (e: Experience) => site.companies[e.company]?.link ?? null;

// A reference that matches nothing is a typo in site.json or a fact that moved: fail the build rather than drop it.
function must<T>(found: T | undefined, what: string): T {
  if (found === undefined) throw new Error(`site.json: no ${what}`);
  return found;
}
export const findRole = (company: string) => must(experience.find((e) => e.company === company), `experience entry "${company}"`);

export const feats = {
  role: findRole(site.feats.company),
  items: site.feats.items.map((f) => {
    const facts = findRole(site.feats.company).highlights?.join(' ') ?? '';
    if (!facts.includes(f.n)) throw new Error(`site.json feats: "${f.n}" is not in ${site.feats.company}'s highlights`);
    const project = projects.find((p) => p.name === f.name);
    return { ...f, href: project?.caseStudy ? projectHref(project) : null };
  }),
};
export const shots = site.shots.map(({ project, line, matte }) => {
  const p = must(projects.find((x) => x.name === project), `project "${project}"`);
  return { project: p, line, matte, image: getProjectImage(must(p.images[0], `image for "${project}"`)) };
});
/** Featured projects that are not already shown large. */
export const restProjects = featuredProjects.filter((p) => !shots.some((s) => s.project === p));
