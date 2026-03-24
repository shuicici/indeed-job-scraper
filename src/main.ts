import { Dataset, Actor, log } from 'apify';
import { PlaywrightCrawler } from 'crawlee';

interface Input {
    query: string;
    location?: string;
    limit?: number;
}

async function main() {
    await Actor.init();
    
    const input = await Actor.getInput<Input>();
    
    if (!input || !input.query) {
        throw new Error('Query is required');
    }
    
    const { query, location = '', limit = 20 } = input;
    
    const searchUrl = `https://www.indeed.com/jobs?q=${encodeURIComponent(query)}&l=${encodeURIComponent(location)}`;
    
    log.info(`Searching Indeed: ${query} in ${location}`);
    
    const crawler = new PlaywrightCrawler({
        maxConcurrency: 1,
        maxRequestRetries: 3,
        requestHandlerTimeoutSecs: 90,
        requestHandler: async ({ page }) => {
            await page.waitForSelector('.jobsearch-ResultsList', { timeout: 30000 }).catch(() => {});
            
            const jobs = await page.evaluate(() => {
                const items: any[] = [];
                document.querySelectorAll('.jobsearch-ResultsList > li').forEach(job => {
                    const titleEl = job.querySelector('.jobTitle a');
                    const companyEl = job.querySelector('.companyName');
                    const locationEl = job.querySelector('.companyLocation');
                    const salaryEl = job.querySelector('.salaryText');
                    const summaryEl = job.querySelector('.job-snippet');
                    const dateEl = job.querySelector('.date');
                    
                    if (titleEl) {
                        items.push({
                            title: titleEl.textContent?.trim(),
                            link: 'https://www.indeed.com' + titleEl.getAttribute('href'),
                            company: companyEl?.textContent?.trim(),
                            location: locationEl?.textContent?.trim(),
                            salary: salaryEl?.textContent?.trim(),
                            summary: summaryEl?.textContent?.trim(),
                            postedDate: dateEl?.textContent?.trim()
                        });
                    }
                });
                return items;
            });
            
            await Dataset.pushData({
                query,
                location,
                count: jobs.length,
                jobs: jobs.slice(0, limit)
            });
            
            log.info(`Found ${jobs.length} jobs`);
        }
    });
    
    await crawler.run([{ url: searchUrl }]);
    
    await Actor.exit();
}

main().catch((error) => {
    console.error('Actor error:', error);
    process.exit(1);
});
