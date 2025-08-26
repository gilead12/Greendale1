import "@coinbase/onchainkit/styles.css";
import { ScaffoldEthAppWithProviders } from "~~/components/ScaffoldEthAppWithProviders";
import { ThemeProvider } from "~~/components/ThemeProvider";
import "~~/styles/globals.css";
import "~~/utils/crypto-polyfill";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";

export const metadata = getMetadata({
  title: "Greendale",
  description: "Built with 🏗 Scaffold-ETH 2",
});

const ScaffoldEthApp = ({ children }: { children: React.ReactNode }) => {
  return (
    <html suppressHydrationWarning>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <style
          dangerouslySetInnerHTML={{
            __html: `
            /* Allow the background.png image to show through for main game */
            body:not([data-page="inventory"]):not([data-page="marketplace"]):not([data-page="recipes"]) { 
              background: 
                linear-gradient(
                  to bottom,
                  rgba(0, 0, 0, 0.4) 0%,
                  rgba(0, 0, 0, 0.3) 20%,
                  rgba(0, 0, 0, 0.2) 40%,
                  rgba(0, 0, 0, 0.3) 80%,
                  rgba(0, 0, 0, 0.4) 100%
                ),
                url("/background.png") center/cover no-repeat fixed #2d4a2d !important;
              background-attachment: fixed !important; 
            }
            html:not([data-page="inventory"]):not([data-page="marketplace"]):not([data-page="recipes"]) { 
              background: 
                linear-gradient(
                  to bottom,
                  rgba(0, 0, 0, 0.4) 0%,
                  rgba(0, 0, 0, 0.3) 20%,
                  rgba(0, 0, 0, 0.2) 40%,
                  rgba(0, 0, 0, 0.3) 80%,
                  rgba(0, 0, 0, 0.4) 100%
                ),
                url("/background.png") center/cover no-repeat fixed #2d4a2d !important;
              background-attachment: fixed !important; 
            }

            /* Mobile Devices (Portrait) - 480px and below */
            @media (max-width: 480px) {
              body:not([data-page="inventory"]):not([data-page="marketplace"]):not([data-page="recipes"]), 
              html:not([data-page="inventory"]):not([data-page="marketplace"]):not([data-page="recipes"]) {
                background: 
                  linear-gradient(
                    to bottom,
                    rgba(0, 0, 0, 0.5) 0%,
                    rgba(0, 0, 0, 0.4) 20%,
                    rgba(0, 0, 0, 0.3) 40%,
                    rgba(0, 0, 0, 0.4) 80%,
                    rgba(0, 0, 0, 0.5) 100%
                  ),
                  url("/background.png") center/cover no-repeat scroll #2d4a2d !important;
                background-attachment: scroll !important;
                background-size: cover !important;
                background-position: center center !important;
              }
            }

            /* Mobile Devices (Landscape) and Small Tablets */
            @media (min-width: 481px) and (max-width: 768px) {
              body:not([data-page="inventory"]):not([data-page="marketplace"]):not([data-page="recipes"]), 
              html:not([data-page="inventory"]):not([data-page="marketplace"]):not([data-page="recipes"]) {
                background: 
                  linear-gradient(
                    to bottom,
                    rgba(0, 0, 0, 0.45) 0%,
                    rgba(0, 0, 0, 0.35) 20%,
                    rgba(0, 0, 0, 0.25) 40%,
                    rgba(0, 0, 0, 0.35) 80%,
                    rgba(0, 0, 0, 0.45) 100%
                  ),
                  url("/background.png") center/cover no-repeat scroll #2d4a2d !important;
                background-attachment: scroll !important;
                background-size: cover !important;
                background-position: center center !important;
              }
            }

            /* Tablets and Medium Devices */
            @media (min-width: 769px) and (max-width: 1024px) {
              body:not([data-page="inventory"]):not([data-page="marketplace"]):not([data-page="recipes"]), 
              html:not([data-page="inventory"]):not([data-page="marketplace"]):not([data-page="recipes"]) {
                background: 
                  linear-gradient(
                    to bottom,
                    rgba(0, 0, 0, 0.4) 0%,
                    rgba(0, 0, 0, 0.3) 20%,
                    rgba(0, 0, 0, 0.2) 40%,
                    rgba(0, 0, 0, 0.3) 80%,
                    rgba(0, 0, 0, 0.4) 100%
                  ),
                  url("/background.png") center/cover no-repeat scroll #2d4a2d !important;
                background-attachment: scroll !important;
                background-size: cover !important;
                background-position: center center !important;
              }
            }

            /* Landscape Mobile Orientation Specific */
            @media (max-width: 896px) and (orientation: landscape) {
              body:not([data-page="inventory"]):not([data-page="marketplace"]):not([data-page="recipes"]), 
              html:not([data-page="inventory"]):not([data-page="marketplace"]):not([data-page="recipes"]) {
                background-position: center top !important;
                background-size: auto 100vh !important;
              }
            }
            
            /* Specific page overrides based on URL with responsive considerations */
            body[data-page="inventory"], 
            html[data-page="inventory"] {
              background: linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14) !important;
              background-attachment: fixed !important;
            }
            
            body[data-page="marketplace"], 
            html[data-page="marketplace"] {
              background: linear-gradient(135deg, #2A4D3A, #1F3A2C, #1F2A1F) !important;
              background-attachment: fixed !important;
            }
            
            body[data-page="recipes"], 
            html[data-page="recipes"] {
              background: linear-gradient(135deg, #4A3728, #3D2B1F, #2F1B14) !important;
              background-attachment: fixed !important;
            }

            /* Mobile responsive overrides for specific pages */
            @media (max-width: 1024px) {
              body[data-page="inventory"], 
              html[data-page="inventory"],
              body[data-page="marketplace"], 
              html[data-page="marketplace"],
              body[data-page="recipes"], 
              html[data-page="recipes"] {
                background-attachment: scroll !important;
              }
            }
          `,
          }}
        />
      </head>
      <body>
        <ThemeProvider enableSystem>
          <ScaffoldEthAppWithProviders>{children}</ScaffoldEthAppWithProviders>
        </ThemeProvider>
      </body>
    </html>
  );
};

export default ScaffoldEthApp;
