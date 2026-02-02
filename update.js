import { Octokit } from "@octokit/rest";
import fs from "fs";
import dotenv from "dotenv";

dotenv.config();

const octokit = new Octokit({ auth: process.env.GH_TOKEN });

async function run() {
  try {
    const { data: user } = await octokit.rest.users.getAuthenticated();
    const username = user.login;

    const excludeOrgs = ["Prasanth-S7"]; 

    console.log(`Fetching merged PRs for ${username}...`);
    const q = `author:${username} type:pr is:merged`; 
    
    const { data: searchResults } = await octokit.rest.search.issuesAndPullRequests({
      q,
      sort: "created", 
      order: "desc",
      per_page: 100, 
    });

    const prsByOrg = {};
    let totalCount = 0;

    searchResults.items.forEach((pr) => {
      const repoFullName = pr.repository_url.split("/repos/")[1];
      const orgName = repoFullName.split("/")[0];

      if (!excludeOrgs.includes(orgName)) {
        if (!prsByOrg[orgName]) {
          prsByOrg[orgName] = {
            latestDate: new Date(0), // Placeholder to find the max date
            prs: []
          };
        }

        const mergedDate = new Date(pr.closed_at || pr.created_at);
        
        if (mergedDate > prsByOrg[orgName].latestDate) {
          prsByOrg[orgName].latestDate = mergedDate;
        }

        prsByOrg[orgName].prs.push({
          repo: repoFullName,
          title: pr.title,
          url: pr.html_url,
          number: pr.number,
          date: pr.closed_at ? pr.closed_at.split("T")[0] : pr.created_at.split("T")[0],
          rawDate: mergedDate
        });
        totalCount++;
      }
    });

    let fileContent = `## My open-source contributions to public organizations.\n\n`;
    fileContent += `#### Total Merged PRs: ${totalCount}\n\n`;

    const sortedOrgs = Object.keys(prsByOrg).sort((a, b) => {
      return prsByOrg[b].latestDate - prsByOrg[a].latestDate;
    });

    sortedOrgs.forEach((org) => {
      fileContent += `### Organization: ${org}\n\n`;
      fileContent += `| Repository | PR Title | Merged Date | Link |\n`;
      fileContent += `| :--- | :--- | :--- | :--- |\n`;

      // Sort PRs within this org (Newest First)
      const latestPRs = prsByOrg[org].prs.sort((a, b) => b.rawDate - a.rawDate);

      latestPRs.forEach((pr) => {
        fileContent += `| \`${pr.repo}\` | ${pr.title} | ${pr.date} | [PR #${pr.number}](${pr.url}) |\n`;
      });
      fileContent += "\n";
    });

    fs.writeFileSync("README.md", fileContent, "utf8");
    console.log(`README.md updated! Latest organization tables are now at the top.`);

  } catch (error) {
    console.error("Error updating README:", error);
    process.exit(1);
  }
}

run();