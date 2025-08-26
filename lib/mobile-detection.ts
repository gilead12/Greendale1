/**
 * Mobile device detection utility
 * Detects if the user is on a mobile or tablet device
 */

export const isMobileDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  
  // Check for mobile user agent
  const userAgent = navigator.userAgent.toLowerCase();
  const mobileKeywords = [
    'android',
    'iphone',
    'ipad',
    'ipod',
    'blackberry',
    'windows phone',
    'mobile',
    'tablet'
  ];
  
  const isMobileUserAgent = mobileKeywords.some(keyword => 
    userAgent.includes(keyword)
  );
  
  // Check for touch capability (additional indicator)
  const hasTouchScreen = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  
  // Check screen size (mobile devices typically have smaller screens)
  const isSmallScreen = window.innerWidth <= 1024;
  
  // Consider it mobile if it has mobile user agent OR (has touch screen AND small screen)
  return isMobileUserAgent || (hasTouchScreen && isSmallScreen);
};

export const isTabletDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  
  const userAgent = navigator.userAgent.toLowerCase();
  const tabletKeywords = ['ipad', 'tablet'];
  
  const isTabletUserAgent = tabletKeywords.some(keyword => 
    userAgent.includes(keyword)
  );
  
  // Check for touch capability and medium screen size
  const hasTouchScreen = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const isMediumScreen = window.innerWidth > 768 && window.innerWidth <= 1024;
  
  return isTabletUserAgent || (hasTouchScreen && isMediumScreen);
};

export const isMobileOrTablet = (): boolean => {
  return isMobileDevice() || isTabletDevice();
}; 